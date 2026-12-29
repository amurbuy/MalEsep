import { ApiError, NetworkError } from '@/lib/api'

const KNOWN_CODES = [
  'phone_taken',
  'invalid_credentials',
  'too_many_requests',
  'google_sign_in_disabled',
  'invalid_google_token',
  'validation',
  'forbidden',
  'farm_not_found',
  'member_not_found',
  'confirm_name_mismatch',
  'invite_not_found',
  'invite_expired',
  'already_member',
]

/** i18n key for anything a request can throw. */
export function errorKey(error: unknown): string {
  if (error instanceof NetworkError) return 'errors.network'
  if (error instanceof ApiError && KNOWN_CODES.includes(error.code)) return `errors.${error.code}`
  return 'errors.unknown'
}
