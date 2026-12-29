import { useSyncExternalStore } from 'react'

import { getUserId, subscribe } from './session'

/** Id of the signed-in user, or null. Re-renders on sign-in and sign-out, also from other tabs. */
export function useUserId(): string | null {
  return useSyncExternalStore(subscribe, getUserId)
}
