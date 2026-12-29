import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { logout, startSession } from '@/features/auth/session'
import i18n, { LANGUAGE_STORAGE_KEY } from '@/i18n'
import { fakeBackend, json, pair } from '@/test/backend'
import { App } from './App'

const me = (memberships: unknown[] = []) =>
  json(200, { id: 'u1', name: 'Айда', phone: '+77011234567', lang: 'ru', memberships })

const farm = (id: string, name: string, my_role: string) => ({
  [`/farms/${id}`]: () => json(200, { id, name, region: null, timezone: 'Asia/Almaty', my_role }),
  [`/farms/${id}/members`]: () => json(200, []),
})

const noContent = () => new Response(null, { status: 204 })

function openApp(path: string) {
  window.history.replaceState(null, '', path)
  render(<App />)
  return userEvent.setup()
}

describe('App', () => {
  beforeEach(async () => {
    fakeBackend({ '/auth/logout': noContent })
    await act(() => logout())
    localStorage.clear()
    await i18n.changeLanguage('ru')
  })

  it('sends a guest to sign-in and switches the language', async () => {
    const user = openApp('/')
    expect(screen.getByRole('heading', { name: 'Вход' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Қазақша' }))
    expect(screen.getByRole('heading', { name: 'Кіру' })).toBeInTheDocument()
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('kk')
    expect(document.documentElement.lang).toBe('kk')
  })

  it('signs in, shows farms with roles, and signs out', async () => {
    const calls = fakeBackend({
      '/auth/login': () => json(200, pair('u1', 'a')),
      '/me': () => me([{ farm_id: 'f1', farm_name: 'Ақ бұлақ', role: 'owner' }]),
      ...farm('f1', 'Ақ бұлақ', 'owner'),
      '/auth/logout': noContent,
    })
    const user = openApp('/login')
    await user.type(screen.getByLabelText('Телефон'), '8 701 123 45 67')
    await user.type(screen.getByLabelText('Пароль'), 'secret-123')
    await user.click(screen.getByRole('button', { name: 'Войти' }))

    expect(await screen.findByRole('heading', { name: 'Ақ бұлақ' })).toBeInTheDocument()
    expect(screen.getByText(/Владелец/)).toBeInTheDocument()
    expect(window.location.pathname).toBe('/farms/f1')
    expect(calls[0].body).toEqual({ phone: '8 701 123 45 67', password: 'secret-123' })

    await user.click(screen.getByRole('button', { name: 'Выйти' }))
    expect(await screen.findByRole('heading', { name: 'Вход' })).toBeInTheDocument()
  })

  it('registers with the language on screen', async () => {
    const calls = fakeBackend({
      '/auth/register': () => json(201, pair('u1', 'a')),
      '/me': () => me(),
    })
    const user = openApp('/register')
    await user.type(screen.getByLabelText('Имя'), 'Айда')
    await user.type(screen.getByLabelText('Телефон'), '87011234567')
    await user.type(screen.getByLabelText('Пароль'), 'secret-123')
    await user.click(screen.getByRole('button', { name: 'Зарегистрироваться' }))

    expect(await screen.findByText('Начните с фермы')).toBeInTheDocument()
    expect(calls[0].body).toMatchObject({ name: 'Айда', lang: 'ru' })
  })

  it('checks the form before sending and focuses the first problem', async () => {
    const calls = fakeBackend({})
    const user = openApp('/register')
    await user.type(screen.getByLabelText('Имя'), 'Айда')
    await user.type(screen.getByLabelText('Телефон'), '123')
    await user.type(screen.getByLabelText('Пароль'), 'short')
    await user.click(screen.getByRole('button', { name: 'Зарегистрироваться' }))

    const phone = screen.getByLabelText('Телефон')
    expect(phone).toHaveFocus()
    expect(phone).toBeInvalid()
    expect(phone).toHaveAccessibleDescription(/Нужно 11 цифр/)
    expect(screen.getByText('Пароль должен быть не короче 8 символов')).toBeInTheDocument()
    expect(calls).toHaveLength(0)

    await user.type(phone, '4')
    expect(phone).toBeValid()
  })

  it.each([
    [401, 'invalid_credentials', 'Неверный телефон или пароль'],
    [429, 'too_many_requests', 'Слишком много попыток. Подождите минуту и попробуйте снова'],
    [500, 'boom', 'Что-то пошло не так. Попробуйте ещё раз'],
  ])('explains a %i answer on sign-in', async (status, detail, message) => {
    fakeBackend({ '/auth/login': () => json(status, { detail }) })
    const user = openApp('/login')
    await user.type(screen.getByLabelText('Телефон'), '87011234567')
    await user.type(screen.getByLabelText('Пароль'), 'wrong')
    await user.click(screen.getByRole('button', { name: 'Войти' }))
    expect(await screen.findByText(message)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Войти' })).toBeEnabled()
  })

  it('shows a taken phone next to the phone field', async () => {
    fakeBackend({ '/auth/register': () => json(409, { detail: 'phone_taken' }) })
    const user = openApp('/register')
    await user.type(screen.getByLabelText('Имя'), 'Айда')
    await user.type(screen.getByLabelText('Телефон'), '87011234567')
    await user.type(screen.getByLabelText('Пароль'), 'secret-123')
    await user.click(screen.getByRole('button', { name: 'Зарегистрироваться' }))
    await screen.findByText(/уже зарегистрирован/)
    expect(screen.getByLabelText('Телефон')).toHaveAccessibleDescription(/уже зарегистрирован/)
  })

  it('keeps the server error when the user leaves the field', async () => {
    fakeBackend({ '/auth/register': () => json(409, { detail: 'phone_taken' }) })
    const user = openApp('/register')
    await user.type(screen.getByLabelText('Имя'), 'Айда')
    await user.type(screen.getByLabelText('Телефон'), '87011234567')
    await user.type(screen.getByLabelText('Пароль'), 'secret-123')
    await user.click(screen.getByRole('button', { name: 'Зарегистрироваться' }))
    await screen.findByText(/уже зарегистрирован/)
    await user.click(screen.getByLabelText('Пароль'))
    expect(screen.getByText(/уже зарегистрирован/)).toBeInTheDocument()
  })

  it('never shows one user the data of another', async () => {
    let answer!: (response: Response) => void
    fakeBackend({
      ...farm('f1', 'Ферма А', 'owner'),
      ...farm('f2', 'Ферма Б', 'member'),
      '/me': ({ token }) =>
        token === 'access-a'
          ? me([{ farm_id: 'f1', farm_name: 'Ферма А', role: 'owner' }])
          : new Promise<Response>((resolve) => (answer = resolve)),
    })
    act(() => startSession(pair('u1', 'a')))
    openApp('/')
    expect(await screen.findByRole('heading', { name: 'Ферма А' })).toBeInTheDocument()

    act(() => startSession(pair('u2', 'b')))
    expect(screen.queryByText('Ферма А')).not.toBeInTheDocument()
    await waitFor(() => expect(answer).toBeDefined())
    answer(me([{ farm_id: 'f2', farm_name: 'Ферма Б', role: 'member' }]))
    expect(await screen.findByRole('heading', { name: 'Ферма Б' })).toBeInTheDocument()
  })
})
