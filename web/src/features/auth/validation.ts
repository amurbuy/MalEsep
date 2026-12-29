export const PASSWORD_MIN_LENGTH = 8

export type Validator = (value: string) => string | undefined

/** Same rule as backend normalize_phone: 11 digits starting with 7 or 8, or 10 digits. */
export const validatePhone: Validator = (value) => {
  if (!value.trim()) return 'errors.required'
  const digits = value.replace(/\D/g, '')
  return /^([78]\d{10}|\d{10})$/.test(digits) ? undefined : 'errors.invalid_phone'
}

export const validateName: Validator = (value) => (value.trim() ? undefined : 'errors.required')

export const validateNewPassword: Validator = (value) =>
  value.length >= PASSWORD_MIN_LENGTH ? undefined : 'errors.short_password'

export const validateExistingPassword: Validator = (value) =>
  value ? undefined : 'errors.required'
