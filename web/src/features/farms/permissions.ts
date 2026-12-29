import type { Role } from '@/features/auth/api'

/**
 * What to show, not what is allowed: the server checks every action itself.
 * Mirrors backend/app/farms/permissions.py.
 */
export const canManageFarm = (role: Role) => role !== 'member'
export const isOwner = (role: Role) => role === 'owner'

/** Owner manages everyone else, admin only plain members. */
export const canRemove = (mine: Role, theirs: Role) =>
  mine === 'owner' ? theirs !== 'owner' : mine === 'admin' && theirs === 'member'
