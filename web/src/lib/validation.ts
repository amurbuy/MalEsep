/** Returns the i18n key of the problem, or undefined when the value is fine. */
export type Validator = (value: string) => string | undefined

/** "  Ақ   бұлақ " -> "Ақ бұлақ", the way HTML shows it anyway. */
export const collapseSpaces = (value: string) => value.trim().replace(/\s+/g, ' ')

export const validateRequired: Validator = (value) => (value.trim() ? undefined : 'errors.required')
