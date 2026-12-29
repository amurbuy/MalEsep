import type { Language } from '@/i18n'
import { request } from '@/lib/api'
import { authedRequest, startSession, type TokenPair } from './session'

export type Role = 'owner' | 'admin' | 'member'

export type Me = {
  id: string
  name: string
  phone: string | null
  lang: Language
  memberships: { farm_id: string; farm_name: string; role: Role }[]
}

async function signIn(path: string, body: unknown): Promise<void> {
  startSession(await request<TokenPair>(path, { method: 'POST', body }))
}

export const login = (body: { phone: string; password: string }) => signIn('/auth/login', body)

export const register = (body: { name: string; phone: string; password: string; lang: Language }) =>
  signIn('/auth/register', body)

export const googleSignIn = (body: { id_token: string; lang: Language }) =>
  signIn('/auth/google', body)

export const fetchMe = () => authedRequest<Me>('/me')
