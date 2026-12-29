/**
 * Who is signed in, and the tokens that prove it.
 *
 * - access token (30 min): memory only
 * - refresh token (30 days): localStorage, so a page reload keeps the user signed in
 *
 * The backend replaces the refresh token on every refresh. The old one can only repeat that
 * refresh (for a lost answer) until the new one is used, then it is rejected. So two
 * refreshes must never run at once, neither in one tab nor across tabs.
 */
import { ApiError, request, type RequestOptions } from '@/lib/api'

export type TokenPair = { access_token: string; refresh_token: string }

export const REFRESH_TOKEN_KEY = 'malesep.refreshToken'
const REFRESH_LOCK = 'malesep.refresh'

let accessToken: string | null = null
let refreshing: Promise<string> | null = null
let userId: string | null = readUserId(localStorage.getItem(REFRESH_TOKEN_KEY))
const listeners = new Set<() => void>()

/** User id from the JWT payload. Not a security check, the server verifies signatures. */
function readUserId(token: string | null): string | null {
  try {
    const payload = token!.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const { sub } = JSON.parse(atob(payload)) as { sub?: unknown }
    return typeof sub === 'string' ? sub : null
  } catch {
    return null
  }
}

function setUserId(next: string | null): void {
  if (next === userId) return
  userId = next
  listeners.forEach((listener) => listener())
}

export function getUserId(): string | null {
  return userId
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function startSession(tokens: TokenPair): void {
  accessToken = tokens.access_token
  localStorage.setItem(REFRESH_TOKEN_KEY, tokens.refresh_token)
  setUserId(readUserId(tokens.refresh_token))
}

function clearSession(): void {
  accessToken = null
  localStorage.removeItem(REFRESH_TOKEN_KEY)
  setUserId(null)
}

/** Signs out on this device at once; telling the server is best effort (may be offline). */
export async function logout(): Promise<void> {
  const refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY)
  clearSession()
  if (refreshToken) await revoke(refreshToken)
}

async function revoke(refreshToken: string): Promise<void> {
  try {
    await request('/auth/logout', { method: 'POST', body: { refresh_token: refreshToken } })
  } catch {
    // Offline or already revoked. The token is gone from this device either way.
  }
}

/** Another tab signed in, signed out or switched user: follow it. */
function syncWithStorage(): void {
  const next = readUserId(localStorage.getItem(REFRESH_TOKEN_KEY))
  if (next === userId) return
  accessToken = null
  refreshing = null // It belongs to the previous user.
  setUserId(next)
}

window.addEventListener('storage', (event) => {
  if (event.key === REFRESH_TOKEN_KEY || event.key === null) syncWithStorage()
})

// A page restored by the Back button missed the storage events.
window.addEventListener('pageshow', (event) => {
  if (event.persisted) syncWithStorage()
})

function refreshAccessToken(): Promise<string> {
  if (refreshing) return refreshing
  const current = withLock(rotateTokens).finally(() => {
    if (refreshing === current) refreshing = null
  })
  refreshing = current
  return current
}

/** Web Locks serialize tabs. Missing on plain http (non-localhost), then only one tab is safe. */
function withLock(task: () => Promise<string>): Promise<string> {
  return navigator.locks ? navigator.locks.request(REFRESH_LOCK, task) : task()
}

async function rotateTokens(): Promise<string> {
  // Read inside the lock: another tab may have just replaced the token.
  const sent = localStorage.getItem(REFRESH_TOKEN_KEY)
  if (!sent) {
    clearSession()
    throw new ApiError(401, 'invalid_token')
  }

  let tokens: TokenPair
  try {
    tokens = await request<TokenPair>('/auth/refresh', {
      method: 'POST',
      body: { refresh_token: sent },
    })
  } catch (error) {
    // Only a rejected token ends the session. Being offline must not sign anyone out.
    const rejected = error instanceof ApiError && error.status === 401
    if (rejected && localStorage.getItem(REFRESH_TOKEN_KEY) === sent) clearSession()
    throw error
  }

  if (localStorage.getItem(REFRESH_TOKEN_KEY) !== sent) {
    // Signed out (or switched user) while waiting: drop the new tokens.
    await revoke(tokens.refresh_token)
    throw new ApiError(401, 'invalid_token')
  }
  startSession(tokens)
  return tokens.access_token
}

/** Backend call on behalf of the signed-in user. Renews an expired access token once. */
export async function authedRequest<T>(
  path: string,
  options: Omit<RequestOptions, 'accessToken'> = {},
): Promise<T> {
  const token = accessToken ?? (await refreshAccessToken())
  try {
    return await request<T>(path, { ...options, accessToken: token })
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) throw error
  }
  // A parallel request may have renewed the token already.
  const fresh = accessToken && accessToken !== token ? accessToken : await refreshAccessToken()
  return request<T>(path, { ...options, accessToken: fresh })
}
