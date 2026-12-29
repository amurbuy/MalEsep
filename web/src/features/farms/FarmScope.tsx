import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { Navigate, Outlet, useParams } from 'react-router'

import { QueryState } from '@/components/QueryState'
import type { Me } from '@/features/auth/api'
import { meKey, useMe } from '@/features/auth/useMe'
import { ApiError } from '@/lib/api'
import { fetchFarm } from './api'
import { saveLastFarm } from './lastFarm'
import type { FarmContext } from './useFarm'

/** Loads the farm from the URL. Not a member (any more): back to the start page. */
export function FarmScope() {
  const me = useMe()
  const { farmId = '' } = useParams()
  const isMember = me.memberships.some((membership) => membership.farm_id === farmId)
  if (!isMember) return <Navigate to="/" replace />
  return <LoadedFarm key={farmId} me={me} farmId={farmId} />
}

function LoadedFarm({ me, farmId }: { me: Me; farmId: string }) {
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: ['farm', farmId],
    queryFn: () => fetchFarm(farmId),
    retry: false,
  })
  const removed = query.error instanceof ApiError && query.error.code === 'farm_not_found'

  useEffect(() => saveLastFarm(me.id, farmId), [me.id, farmId])

  useEffect(() => {
    // Removed from the farm, or the farm is gone: reload the list, FarmScope then redirects.
    if (removed) void queryClient.invalidateQueries({ queryKey: meKey(me.id) })
  }, [removed, queryClient, me.id])

  if (!query.data || removed) return <QueryState query={query} />
  return <Outlet context={{ ...me, farm: query.data } satisfies FarmContext} />
}
