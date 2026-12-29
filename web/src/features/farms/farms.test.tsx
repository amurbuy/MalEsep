import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { App } from '@/app/App'
import type { Role } from '@/features/auth/api'
import { logout, startSession } from '@/features/auth/session'
import i18n from '@/i18n'
import { fakeBackend, json, pair, type Call } from '@/test/backend'

type FarmRow = { farm_id: string; farm_name: string; role: Role }

const noContent = () => new Response(null, { status: 204 })
const people = (mine: Role) => [
  { user_id: 'boss', name: 'Асан', role: 'owner', joined_at: '' },
  { user_id: 'adm', name: 'Болат', role: 'admin', joined_at: '' },
  { user_id: 'mem', name: 'Серик', role: 'member', joined_at: '' },
  ...(mine === 'owner' ? [] : [{ user_id: 'u1', name: 'Айда', role: mine, joined_at: '' }]),
]
const membersFor = (mine: Role) =>
  mine === 'owner'
    ? people(mine).map((p) => (p.user_id === 'boss' ? { ...p, user_id: 'u1' } : p))
    : people(mine)

/** A signed-in user with one farm "Ақ бұлақ" (id f1) in the given role. */
function backend(role: Role | null, extra: Parameters<typeof fakeBackend>[0] = {}) {
  const farms: FarmRow[] = role ? [{ farm_id: 'f1', farm_name: 'Ақ бұлақ', role }] : []
  const farm = (id: string, name: string, my_role: Role) =>
    json(200, { id, name, region: null, timezone: 'Asia/Almaty', my_role })
  return fakeBackend({
    '/me': () => json(200, { id: 'u1', name: 'Айда', phone: null, lang: 'ru', memberships: farms }),
    '/farms/f1': () => farm('f1', 'Ақ бұлақ', role ?? 'member'),
    '/farms/f1/members': () => json(200, membersFor(role ?? 'member')),
    '/farms/f2': () => farm('f2', 'Көк төбе', 'owner'),
    '/farms/f2/members': () => json(200, []),
    ...extra,
  })
}

function open(path: string) {
  act(() => startSession(pair('u1', 'a')))
  window.history.replaceState(null, '', path)
  render(<App />, { wrapper: StrictMode })
  return userEvent.setup()
}

const button = (name: string | RegExp) => screen.queryByRole('button', { name })
const sent = (calls: Call[], method: string) => calls.filter((call) => call.method === method)

describe('farms', () => {
  beforeEach(async () => {
    fakeBackend({ '/auth/logout': noContent })
    await act(() => logout())
    localStorage.clear()
    await i18n.changeLanguage('ru')
  })

  it.each<[Role, { invite: boolean; settings: boolean; leave: boolean; manage: string[] }]>([
    ['owner', { invite: true, settings: true, leave: false, manage: ['Болат', 'Серик'] }],
    ['admin', { invite: true, settings: true, leave: true, manage: ['Серик'] }],
    ['member', { invite: false, settings: false, leave: true, manage: [] }],
  ])('shows %s only the allowed buttons', async (role, expected) => {
    backend(role)
    open('/farms/f1')
    await screen.findByText('Серик')

    expect(!!button('Пригласить')).toBe(expected.invite)
    expect(!!screen.queryByRole('link', { name: 'Настройки фермы' })).toBe(expected.settings)
    expect(!!button('Покинуть ферму')).toBe(expected.leave)
    const manage = screen.queryAllByRole('button', { name: /^Изменить: / })
    expect(manage.map((b) => b.getAttribute('aria-label')!.replace('Изменить: ', ''))).toEqual(
      expected.manage,
    )
  })

  it.each<[Role, string[]]>([
    ['owner', ['Сделать администратором', 'Передать ферму', 'Убрать из фермы']],
    ['admin', ['Убрать из фермы']],
  ])('offers %s the right actions for a member', async (role, actions) => {
    backend(role)
    const user = open('/farms/f1')
    await user.click(await screen.findByRole('button', { name: 'Изменить: Серик' }))
    const buttons = within(screen.getByRole('dialog')).getAllByRole('button')
    expect(buttons.map((b) => b.textContent).filter(Boolean)).toEqual(actions)
  })

  it('keeps a member out of the settings page', async () => {
    backend('member')
    open('/farms/f1/settings')
    await screen.findByText('Серик')
    expect(window.location.pathname).toBe('/farms/f1')
  })

  it('lets an admin edit the farm but not delete it', async () => {
    const calls = backend('admin', { 'PATCH /farms/f1': () => json(200, {}) })
    const user = open('/farms/f1/settings')
    const name = await screen.findByLabelText('Название фермы')
    expect(name).toHaveValue('Ақ бұлақ')
    expect(button('Удалить ферму')).toBeNull()

    await user.type(name, ' 2')
    await user.click(screen.getByRole('button', { name: 'Сохранить' }))
    expect(await screen.findByText('Сохранено')).toBeInTheDocument()
    expect(sent(calls, 'PATCH')[0].body).toEqual({ name: 'Ақ бұлақ 2', region: null })

    await user.clear(name)
    expect(screen.queryByText('Сохранено')).toBeNull()
  })

  it('creates the first farm and opens it', async () => {
    const calls = backend(null, {
      'POST /farms': () => json(201, { id: 'f2', name: 'Көк төбе', my_role: 'owner' }),
    })
    const user = open('/')
    await user.click(await screen.findByRole('link', { name: 'Создать ферму' }))
    await user.click(screen.getByRole('button', { name: 'Создать ферму' }))
    expect(screen.getByLabelText('Название фермы')).toBeInvalid()

    await user.type(screen.getByLabelText('Название фермы'), 'Көк төбе')
    await user.click(screen.getByRole('button', { name: 'Создать ферму' }))
    expect(await screen.findByRole('heading', { name: 'Көк төбе' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/farms/f2')
    expect(sent(calls, 'POST')).toHaveLength(1)
  })

  it('opens the farm used last time', async () => {
    localStorage.setItem('malesep.lastFarm.u1', 'f2')
    backend(null, {
      '/me': () =>
        json(200, {
          id: 'u1',
          name: 'Айда',
          memberships: [
            { farm_id: 'f1', farm_name: 'Ақ бұлақ', role: 'member' },
            { farm_id: 'f2', farm_name: 'Көк төбе', role: 'owner' },
          ],
        }),
    })
    const user = open('/')
    await screen.findByRole('heading', { name: 'Көк төбе' })

    await user.click(screen.getByRole('button', { name: 'Көк төбе' }))
    await user.click(screen.getByRole('link', { name: /Ақ бұлақ/ }))
    expect(await screen.findByRole('heading', { name: 'Ақ бұлақ' })).toBeInTheDocument()
    expect(localStorage.getItem('malesep.lastFarm.u1')).toBe('f1')
  })

  it('leaves the page when removed from the farm meanwhile', async () => {
    let member = true
    backend('member', {
      '/me': () => {
        const memberships = member ? [{ farm_id: 'f1', farm_name: 'Ақ бұлақ', role: 'member' }] : []
        member = false
        return json(200, { id: 'u1', name: 'Айда', memberships })
      },
      '/farms/f1': () => json(404, { detail: 'farm_not_found' }),
    })
    open('/farms/f1')
    expect(await screen.findByText('Начните с фермы')).toBeInTheDocument()
  })

  /** A server that remembers roles, so tests see the state after the action. */
  function livingFarm() {
    const members = membersFor('owner')
    const mine = () => members.find((m) => m.user_id === 'u1')!.role
    const calls = backend('owner', {
      '/me': () =>
        json(200, {
          id: 'u1',
          name: 'Айда',
          memberships: [{ farm_id: 'f1', farm_name: 'Ақ бұлақ', role: mine() }],
        }),
      '/farms/f1': () =>
        json(200, { id: 'f1', name: 'Ақ бұлақ', timezone: 'Asia/Almaty', my_role: mine() }),
      'GET /farms/f1/members': () => json(200, members),
      'PATCH /farms/f1/members/mem': ({ body }) => {
        const { role } = body as { role: Role }
        if (role === 'owner') members.find((m) => m.user_id === 'u1')!.role = 'admin'
        members.find((m) => m.user_id === 'mem')!.role = role
        return json(200, {})
      },
      'DELETE /farms/f1/members/mem': () => {
        members.splice(
          members.findIndex((m) => m.user_id === 'mem'),
          1,
        )
        return noContent()
      },
    })
    return calls
  }
  const row = (name: string) => screen.getByText(name).closest('li')!

  it('changes a role and shows it', async () => {
    livingFarm()
    const user = open('/farms/f1')
    await user.click(await screen.findByRole('button', { name: 'Изменить: Серик' }))
    await user.click(screen.getByRole('button', { name: 'Сделать администратором' }))
    await waitFor(() => expect(row('Серик')).toHaveTextContent('Администратор'))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('transfers the farm only after confirmation and loses owner rights', async () => {
    const calls = livingFarm()
    const user = open('/farms/f1')
    await user.click(await screen.findByRole('button', { name: 'Изменить: Серик' }))
    await user.click(screen.getByRole('button', { name: 'Передать ферму' }))
    expect(sent(calls, 'PATCH')).toHaveLength(0)
    expect(screen.getByRole('button', { name: 'Отмена' })).toHaveFocus()

    await user.click(screen.getByRole('button', { name: 'Передать' }))
    await waitFor(() => expect(row('Серик')).toHaveTextContent('Владелец'))
    expect(await screen.findByRole('button', { name: 'Покинуть ферму' })).toBeInTheDocument()
    expect(button(/^Изменить: /)).toBeNull()
  })

  it('removes a member', async () => {
    livingFarm()
    const user = open('/farms/f1')
    await user.click(await screen.findByRole('button', { name: 'Изменить: Серик' }))
    await user.click(screen.getByRole('button', { name: 'Убрать из фермы' }))
    await user.click(screen.getByRole('button', { name: 'Убрать' }))
    await waitFor(() => expect(screen.queryByText('Серик')).toBeNull())
  })

  it('cannot be cancelled or closed while the request is running', async () => {
    let answer!: (response: Response) => void
    backend('owner', {
      'DELETE /farms/f1/members/mem': () => new Promise<Response>((resolve) => (answer = resolve)),
    })
    const user = open('/farms/f1')
    await user.click(await screen.findByRole('button', { name: 'Изменить: Серик' }))
    await user.click(screen.getByRole('button', { name: 'Убрать из фермы' }))
    await user.click(screen.getByRole('button', { name: 'Убрать' }))
    expect(screen.getByRole('button', { name: 'Отмена' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Закрыть' })).toBeDisabled()
    expect(screen.getByRole('dialog')).toHaveAttribute('closedby', 'none')
    answer(noContent())
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('closes a dialog with the X button and opens it again', async () => {
    backend('owner')
    const user = open('/farms/f1')
    for (let round = 0; round < 2; round++) {
      await user.click(await screen.findByRole('button', { name: 'Пригласить' }))
      await user.click(screen.getByRole('button', { name: 'Закрыть' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    }
  })

  it('recovers when the answer to joining was lost', async () => {
    let joined = false
    backend(null, {
      '/me': () =>
        json(200, {
          id: 'u1',
          name: 'Айда',
          memberships: joined ? [{ farm_id: 'f2', farm_name: 'Көк төбе', role: 'member' }] : [],
        }),
      '/invites/K7MQ3XPA': () =>
        joined
          ? json(409, { detail: 'already_member' })
          : json(200, { farm_name: 'Көк төбе', role: 'member' }),
      'POST /invites/K7MQ3XPA/accept': () => {
        joined = true
        return Promise.reject(new TypeError('Failed to fetch'))
      },
    })
    const user = open('/invite/K7MQ3XPA')
    await user.click(await screen.findByRole('button', { name: 'Вступить' }))
    expect(await screen.findByText('Вы уже участник этой фермы')).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Мои фермы' }))
    expect(await screen.findByRole('heading', { name: 'Көк төбе' })).toBeInTheDocument()
  })

  it('keeps the dialog open and explains a refused action', async () => {
    backend('admin', {
      'DELETE /farms/f1/members/mem': () => json(403, { detail: 'forbidden' }),
    })
    const user = open('/farms/f1')
    await user.click(await screen.findByRole('button', { name: 'Изменить: Серик' }))
    await user.click(screen.getByRole('button', { name: 'Убрать из фермы' }))
    await user.click(screen.getByRole('button', { name: 'Убрать' }))
    expect(await screen.findByText(/больше нет прав/)).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('leaves the farm', async () => {
    const calls = backend('member', { 'DELETE /farms/f1/members/u1': noContent })
    const user = open('/farms/f1')
    await user.click(await screen.findByRole('button', { name: 'Покинуть ферму' }))
    await user.click(screen.getByRole('button', { name: 'Покинуть' }))
    expect(await screen.findByText('Начните с фермы')).toBeInTheDocument()
    expect(sent(calls, 'DELETE')).toHaveLength(1)
  })

  it('deletes the farm only when its name is typed exactly', async () => {
    const calls = backend('owner', { 'DELETE /farms/f1': noContent })
    const user = open('/farms/f1/settings')
    await user.click(await screen.findByRole('button', { name: 'Удалить ферму' }))
    const dialog = within(screen.getByRole('dialog'))
    await user.type(dialog.getByLabelText('Название фермы'), 'Ақ')
    await user.click(dialog.getByRole('button', { name: 'Удалить навсегда' }))
    expect(dialog.getByText('Название не совпадает')).toBeInTheDocument()
    expect(sent(calls, 'DELETE')).toHaveLength(0)

    await user.type(dialog.getByLabelText('Название фермы'), ' бұлақ')
    await user.click(dialog.getByRole('button', { name: 'Удалить навсегда' }))
    expect(await screen.findByText('Начните с фермы')).toBeInTheDocument()
    expect(sent(calls, 'DELETE')[0].body).toEqual({ confirm_name: 'Ақ бұлақ' })
  })

  it('creates an invite and copies the link', async () => {
    const link = 'http://localhost:5173/invite/K7MQ3XPA'
    const calls = backend('owner', {
      'POST /farms/f1/invites': () =>
        json(201, { code: 'K7MQ3XPA', link, role: 'admin', expires_at: '2027-01-05T12:00:00Z' }),
    })
    const user = open('/farms/f1')
    await user.click(await screen.findByRole('button', { name: 'Пригласить' }))
    await user.click(screen.getByRole('radio', { name: /Администратор/ }))
    await user.click(screen.getByRole('button', { name: 'Создать приглашение' }))
    expect(await screen.findByText('K7MQ 3XPA')).toBeInTheDocument()
    expect(screen.getByText(/до 5 января/)).toBeInTheDocument()
    expect(sent(calls, 'POST')[0].body).toEqual({ role: 'admin' })

    await user.click(screen.getByRole('button', { name: 'Скопировать ссылку' }))
    expect(await screen.findByText('Ссылка скопирована')).toBeInTheDocument()
    expect(await navigator.clipboard.readText()).toBe(link)
  })

  it('an admin can invite only members', async () => {
    backend('admin')
    const user = open('/farms/f1')
    await user.click(await screen.findByRole('button', { name: 'Пригласить' }))
    expect(screen.getAllByRole('radio')).toHaveLength(1)
  })

  it('brings a guest back to the invite after sign-in, then joins', async () => {
    backend(null, {
      '/auth/login': () => json(200, pair('u1', 'a')),
      '/invites/K7MQ3XPA': () => json(200, { farm_name: 'Көк төбе', role: 'member' }),
      'POST /invites/K7MQ3XPA/accept': () =>
        json(201, { farm_id: 'f2', farm_name: 'Көк төбе', role: 'member' }),
    })
    window.history.replaceState(null, '', '/invite/K7MQ3XPA')
    render(<App />)
    const user = userEvent.setup()
    // The target survives a detour through registration.
    await user.click(screen.getByRole('link', { name: 'Регистрация' }))
    await user.click(screen.getByRole('link', { name: 'Войти' }))
    await user.type(screen.getByLabelText('Телефон'), '87011234567')
    await user.type(screen.getByLabelText('Пароль'), 'secret-123')
    await user.click(screen.getByRole('button', { name: 'Войти' }))

    expect(await screen.findByText('Вас приглашают на ферму «Көк төбе»')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Вступить' }))
    expect(await screen.findByRole('heading', { name: 'Көк төбе' })).toBeInTheDocument()
  })

  it.each([
    [404, 'invite_not_found', /Такого приглашения нет/],
    [410, 'invite_expired', /уже использовано или его срок истёк/],
    [409, 'already_member', /уже участник/],
  ])('explains a %i invite', async (status, detail, message) => {
    backend('member', { '/invites/K7MQ3XPA': () => json(status, { detail }) })
    open('/invite/K7MQ3XPA')
    expect(await screen.findByText(message)).toBeInTheDocument()
    expect(button('Вступить')).toBeNull()
  })

  it.each(['k7mq-3xpa', 'https://malesep.kz/invite/K7MQ3XPA'])(
    'understands the code typed as %s',
    async (typed) => {
      const preview = vi.fn(() => json(404, { detail: 'invite_not_found' }))
      backend(null, { '/invites/K7MQ3XPA': preview })
      const user = open('/invite')
      await user.type(await screen.findByLabelText('Код приглашения'), typed)
      await user.click(screen.getByRole('button', { name: 'Далее' }))
      await waitFor(() => expect(preview).toHaveBeenCalled())
    },
  )
})
