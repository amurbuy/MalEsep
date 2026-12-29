import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { fakeBackend, json, pair, token } from '@/test/backend'
import { REFRESH_TOKEN_KEY } from './session'

/** A fresh module = a reloaded page: memory is empty, localStorage stays. */
async function loadPage(savedToken?: string) {
  if (savedToken) localStorage.setItem(REFRESH_TOKEN_KEY, savedToken)
  vi.resetModules()
  return import('./session')
}

const saved = () => localStorage.getItem(REFRESH_TOKEN_KEY)
const unauthorized = () => json(401, { detail: 'invalid_token' })

describe('session', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => vi.unstubAllGlobals())

  it('restores the session after a reload using the refresh token', async () => {
    const session = await loadPage(token('u1', 'r0'))
    const calls = fakeBackend({
      '/auth/refresh': () => json(200, pair('u1', 'r1')),
      '/me': () => json(200, { name: 'Aida' }),
    })
    expect(session.getUserId()).toBe('u1')

    await expect(session.authedRequest('/me')).resolves.toEqual({ name: 'Aida' })
    expect(calls.map((c) => c.path)).toEqual(['/auth/refresh', '/me'])
    expect(calls[1].token).toBe('access-r1')
    expect(saved()).toBe(token('u1', 'r1'))
  })

  it('renews an expired access token once for parallel requests', async () => {
    const session = await loadPage()
    session.startSession(pair('u1', 'old'))
    const me = (call: { token: string | null }) =>
      call.token === 'access-new' ? json(200, {}) : unauthorized()
    const calls = fakeBackend({
      '/auth/refresh': () => json(200, pair('u1', 'new')),
      '/me': me,
      '/farms': me,
    })

    await Promise.all([session.authedRequest('/me'), session.authedRequest('/farms')])
    expect(calls.filter((c) => c.path === '/auth/refresh')).toHaveLength(1)
  })

  it('signs out when the server rejects the refresh token', async () => {
    const session = await loadPage(token('u1', 'r0'))
    fakeBackend({ '/auth/refresh': unauthorized })

    await expect(session.authedRequest('/me')).rejects.toMatchObject({ status: 401 })
    expect(session.getUserId()).toBeNull()
    expect(saved()).toBeNull()
  })

  it.each([
    ['offline', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['server error', () => json(502, {})],
  ])('stays signed in when refresh fails: %s', async (_, refresh) => {
    const session = await loadPage(token('u1', 'r0'))
    fakeBackend({ '/auth/refresh': refresh })

    await expect(session.authedRequest('/me')).rejects.toThrow()
    expect(session.getUserId()).toBe('u1')
    expect(saved()).toBe(token('u1', 'r0'))
  })

  it('reports a lost connection as NetworkError', async () => {
    const { request, NetworkError } = await import('@/lib/api')
    fakeBackend({ '/me': () => Promise.reject(new TypeError('Failed to fetch')) })
    await expect(request('/me')).rejects.toBeInstanceOf(NetworkError)
  })

  it('does not come back to life when signed out during a refresh', async () => {
    const session = await loadPage(token('u1', 'r0'))
    let answer!: (response: Response) => void
    const calls = fakeBackend({
      '/auth/refresh': () => new Promise<Response>((resolve) => (answer = resolve)),
      '/auth/logout': () => new Response(null, { status: 204 }),
    })

    const pending = session.authedRequest('/me')
    await vi.waitFor(() => expect(answer).toBeDefined())
    await session.logout()
    answer(json(200, pair('u1', 'r1')))

    await expect(pending).rejects.toMatchObject({ status: 401 })
    expect(session.getUserId()).toBeNull()
    expect(saved()).toBeNull()
    // The token issued too late is revoked as well.
    expect(calls.at(-1)).toMatchObject({
      path: '/auth/logout',
      body: { refresh_token: token('u1', 'r1') },
    })
  })

  it('signs out on this device even when offline', async () => {
    const session = await loadPage(token('u1', 'r0'))
    fakeBackend({ '/auth/logout': () => Promise.reject(new TypeError('Failed to fetch')) })
    await session.logout()
    expect(session.getUserId()).toBeNull()
    expect(saved()).toBeNull()
  })

  it('follows sign-out and user switch made in another tab', async () => {
    const session = await loadPage(token('u1', 'r0'))
    const listener = vi.fn()
    session.subscribe(listener)
    const otherTabSaves = (value: string | null) => {
      if (value) localStorage.setItem(REFRESH_TOKEN_KEY, value)
      else localStorage.removeItem(REFRESH_TOKEN_KEY)
      window.dispatchEvent(new StorageEvent('storage', { key: REFRESH_TOKEN_KEY }))
    }

    otherTabSaves(token('u1', 'r1'))
    expect(listener).not.toHaveBeenCalled()
    otherTabSaves(token('u2', 'r0'))
    expect(session.getUserId()).toBe('u2')
    otherTabSaves(null)
    expect(session.getUserId()).toBeNull()
  })

  it('does not hand the previous user pending refresh to the next user', async () => {
    const session = await loadPage(token('u1', 'r0'))
    let answerFirst!: (response: Response) => void
    fakeBackend({
      '/auth/refresh': ({ body }) =>
        (body as { refresh_token: string }).refresh_token === token('u1', 'r0')
          ? new Promise<Response>((resolve) => (answerFirst = resolve))
          : json(200, pair('u2', 'r1')),
      '/auth/logout': () => new Response(null, { status: 204 }),
      '/me': (call) => json(200, { token: call.token }),
    })
    const first = session.authedRequest('/me')
    first.catch(() => {})
    await vi.waitFor(() => expect(answerFirst).toBeDefined())

    localStorage.setItem(REFRESH_TOKEN_KEY, token('u2', 'r0'))
    window.dispatchEvent(new StorageEvent('storage', { key: REFRESH_TOKEN_KEY }))
    const second = session.authedRequest('/me')
    answerFirst(json(200, pair('u1', 'r1')))

    await expect(second).resolves.toEqual({ token: 'access-r1' })
    await expect(first).rejects.toMatchObject({ status: 401 })
    expect(session.getUserId()).toBe('u2')
  })

  it('notices a user switch when the Back button restores the page', async () => {
    const session = await loadPage(token('u1', 'r0'))
    localStorage.setItem(REFRESH_TOKEN_KEY, token('u2', 'r0'))
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
    expect(session.getUserId()).toBe('u2')
  })

  it('takes the newest token after waiting for another tab', async () => {
    const session = await loadPage(token('u1', 'r0'))
    vi.stubGlobal('navigator', {
      locks: {
        request: async (_name: string, task: () => Promise<string>) => {
          // The other tab held the lock and replaced the token meanwhile.
          localStorage.setItem(REFRESH_TOKEN_KEY, token('u1', 'r1'))
          return task()
        },
      },
    })
    const calls = fakeBackend({
      '/auth/refresh': () => json(200, pair('u1', 'r2')),
      '/me': () => json(200, {}),
    })
    await session.authedRequest('/me')
    expect(calls[0].body).toEqual({ refresh_token: token('u1', 'r1') })
  })

  it('treats a damaged token as signed out', async () => {
    const session = await loadPage('garbage')
    expect(session.getUserId()).toBeNull()
  })
})
