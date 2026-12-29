import { useQueryClient } from '@tanstack/react-query'
import { useOutletContext } from 'react-router'

import type { Me } from './api'

type Membership = Me['memberships'][number]

export const meKey = (userId: string) => ['me', userId]

/** The signed-in user. Available on every page inside SignedInLayout. */
export const useMe = () => useOutletContext<Me>()

/** Updates the farm list right after joining or leaving, without waiting for the network. */
export function useMembershipCache() {
  const queryClient = useQueryClient()
  const me = useMe()
  const update = async (change: (current: Membership[]) => Membership[]) => {
    const queryKey = meKey(me.id)
    await queryClient.cancelQueries({ queryKey }) // An older answer must not overwrite this.
    queryClient.setQueryData<Me>(
      queryKey,
      (data) => data && { ...data, memberships: change(data.memberships) },
    )
  }
  const without = (farmId: string) => (list: Membership[]) =>
    list.filter((membership) => membership.farm_id !== farmId)

  return {
    add: (membership: Membership) =>
      update((list) => [...without(membership.farm_id)(list), membership]),
    remove: (farmId: string) => update(without(farmId)),
  }
}
