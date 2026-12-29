import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { errorKey } from './errorKey'

/**
 * A failed change means the screen may be out of date: the answer was lost after the server
 * did the work, or someone else changed the farm. Reload everything, then report the error.
 */
export function useRefreshOnError() {
  const queryClient = useQueryClient()
  return async <T>(action: () => Promise<T>): Promise<T> => {
    try {
      return await action()
    } catch (error) {
      void queryClient.invalidateQueries()
      throw error
    }
  }
}

/** Runs one request started by a button: blocks double clicks and keeps the error. */
export function useAction() {
  const refreshOnError = useRefreshOnError()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string>()

  async function run(action: () => Promise<unknown>) {
    if (pending) return
    setPending(true)
    setError(undefined)
    try {
      await refreshOnError(action)
    } catch (reason) {
      setError(errorKey(reason))
    } finally {
      setPending(false)
    }
  }

  return { pending, error, run }
}
