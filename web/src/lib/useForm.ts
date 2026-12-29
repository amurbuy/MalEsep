import { useState, type FocusEvent, type FormEvent } from 'react'

import { ApiError } from '@/lib/api'
import { errorKey } from './errorKey'
import type { Validator } from './validation'

/**
 * Validation timing for every form: check a field when the user moves on to the next one,
 * clear its error while typing, check everything on submit and focus the first problem.
 */
export function useForm<Name extends string>(
  validators: Record<Name, Validator>,
  submit: (values: Record<Name, string>) => Promise<void>,
  /** Server error codes that belong to one field, e.g. { phone_taken: 'phone' }. */
  serverFieldErrors: Record<string, NoInfer<Name>> = {},
) {
  const names = Object.keys(validators) as Name[]
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<Name, string>>>({})
  const [formError, setFormError] = useState<string>()
  const [pending, setPending] = useState(false)

  const setFieldError = (name: Name, error: string | undefined) =>
    setFieldErrors((current) => ({ ...current, [name]: error }))

  const field = (name: Name) => ({
    name,
    error: fieldErrors[name],
    onChange: () => setFieldError(name, undefined),
    onBlur: (event: FocusEvent<HTMLInputElement>) => {
      // Only when moving on to another input. An error appearing while the user clicks
      // a button or link would move it from under the pointer.
      if (!(event.relatedTarget instanceof HTMLInputElement)) return
      const { value } = event.currentTarget
      const error = value ? validators[name](value) : undefined
      if (error) setFieldError(name, error) // Never clears: it could be the server's answer.
    },
  })

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const form = event.currentTarget
    const data = new FormData(form)
    const values = {} as Record<Name, string>
    const errors: Partial<Record<Name, string>> = {}
    for (const name of names) {
      values[name] = String(data.get(name) ?? '')
      errors[name] = validators[name](values[name])
    }
    setFieldErrors(errors)
    setFormError(undefined)

    const focus = (name: Name) => (form.elements.namedItem(name) as HTMLElement | null)?.focus()
    const firstInvalid = names.find((name) => errors[name])
    if (firstInvalid) return focus(firstInvalid)

    setPending(true)
    try {
      await submit(values)
    } catch (error) {
      const name = error instanceof ApiError ? serverFieldErrors[error.code] : undefined
      if (name) {
        setFieldError(name, errorKey(error))
        focus(name)
      } else {
        setFormError(errorKey(error))
      }
    } finally {
      setPending(false)
    }
  }

  return { field, formError, setFormError, pending, onSubmit }
}
