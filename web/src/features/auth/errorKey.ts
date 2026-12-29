import { ApiError, NetworkError } from '@/lib/api'

const KNOWN_CODES = [
  'phone_taken',
  'invalid_credentials',
  'too_many_requests',
  'google_sign_in_disabled',
  'invalid_google_token',
  'validation',
]

/** i18n key for anything a request can throw. */
export function errorKey(error: unknown): string {
  if (error instanceof NetworkError) return 'errors.network'
  if (error instanceof ApiError && KNOWN_CODES.includes(error.code)) return `errors.${error.code}`
  return 'errors.unknown'
}
