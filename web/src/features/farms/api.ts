import type { Role } from '@/features/auth/api'
import { authedRequest } from '@/features/auth/session'

export type InviteRole = 'admin' | 'member'

export type Farm = {
  id: string
  name: string
  region: string | null
  timezone: string
  my_role: Role
}

export type Member = { user_id: string; name: string; role: Role; joined_at: string }

export type Invite = { code: string; link: string; role: InviteRole; expires_at: string }

export type FarmDetails = { name: string; region: string | null }

export const createFarm = (body: FarmDetails) =>
  authedRequest<Farm>('/farms', { method: 'POST', body })

export const fetchFarm = (farmId: string) => authedRequest<Farm>(`/farms/${farmId}`)

export const updateFarm = (farmId: string, body: FarmDetails) =>
  authedRequest<Farm>(`/farms/${farmId}`, { method: 'PATCH', body })

export const deleteFarm = (farmId: string, confirmName: string) =>
  authedRequest<void>(`/farms/${farmId}`, {
    method: 'DELETE',
    body: { confirm_name: confirmName },
  })

export const fetchMembers = (farmId: string) => authedRequest<Member[]>(`/farms/${farmId}/members`)

/** Role "owner" transfers the farm: the current owner becomes an admin. */
export const changeRole = (farmId: string, userId: string, role: Role) =>
  authedRequest<Member>(`/farms/${farmId}/members/${userId}`, { method: 'PATCH', body: { role } })

/** Removing yourself means leaving the farm. */
export const removeMember = (farmId: string, userId: string) =>
  authedRequest<void>(`/farms/${farmId}/members/${userId}`, { method: 'DELETE' })

export const createInvite = (farmId: string, role: InviteRole) =>
  authedRequest<Invite>(`/farms/${farmId}/invites`, { method: 'POST', body: { role } })

export const previewInvite = (code: string) =>
  authedRequest<{ farm_name: string; role: InviteRole }>(`/invites/${encodeURIComponent(code)}`)

export const acceptInvite = (code: string) =>
  authedRequest<{ farm_id: string; farm_name: string; role: Role }>(
    `/invites/${encodeURIComponent(code)}/accept`,
    { method: 'POST' },
  )
