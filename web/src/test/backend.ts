import { vi } from 'vitest'

export type Call = { method: string; path: string; body: unknown; token: string | null }
type Handler = (call: Call) => Response | Promise<Response>

export const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status })

/** Unsigned JWT look-alike: the client only reads `sub`. */
export const token = (sub: string, id: string) => `h.${btoa(JSON.stringify({ sub, id }))}.s`

export const pair = (sub: string, id: string) => ({
  access_token: `access-${id}`,
  refresh_token: token(sub, id),
})

/** Replaces fetch with handlers keyed by "path" or "METHOD path" and records every call. */
export function fakeBackend(handlers: Record<string, Handler>): Call[] {
  const calls: Call[] = []
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const path = url.replace('/api/v1', '')
    const call: Call = {
      method: init.method ?? 'GET',
      path,
      body: init.body ? JSON.parse(init.body as string) : undefined,
      token: new Headers(init.headers).get('Authorization')?.replace('Bearer ', '') ?? null,
    }
    calls.push(call)
    if (path === '/health') return json(200, { status: 'ok', db: 'ok' })
    const handler = handlers[`${call.method} ${path}`] ?? handlers[path]
    if (!handler) throw new Error(`Unexpected request: ${call.method} ${path}`)
    return handler(call)
  })
  return calls
}
