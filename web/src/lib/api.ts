/** The server answered with an error. `code` is the backend's `detail` string. */
export class ApiError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string) {
    super(`${status} ${code}`)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

/** The request never got an answer: offline, timeout or server unreachable. */
export class NetworkError extends Error {
  constructor(cause: unknown) {
    super('network', { cause })
    this.name = 'NetworkError'
  }
}

export type RequestOptions = {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  body?: unknown
  accessToken?: string
}

const TIMEOUT_MS = 20_000

/** One HTTP call to the backend. Knows nothing about sessions, see features/auth/session.ts. */
export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {}
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  if (options.accessToken) headers.Authorization = `Bearer ${options.accessToken}`

  let response: Response
  let text: string
  try {
    response = await fetch(`/api/v1${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    text = await response.text()
  } catch (error) {
    throw new NetworkError(error)
  }

  if (!response.ok) throw new ApiError(response.status, errorCode(response.status, text))
  return (text ? JSON.parse(text) : undefined) as T
}

function errorCode(status: number, text: string): string {
  if (status === 422) return 'validation'
  try {
    const { detail } = JSON.parse(text) as { detail?: unknown }
    if (typeof detail === 'string') return detail
  } catch {
    // Not JSON: a proxy or gateway answered instead of FastAPI.
  }
  return 'server_error'
}
