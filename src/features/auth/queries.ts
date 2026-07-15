import 'server-only'

import { redirect } from 'next/navigation'
import { cache } from 'react'
import { ForbiddenError, UnauthorizedError } from '@/core/errors'
import { createClient } from '@/lib/supabase/server'
import type { Tables, UserRole } from '@/types/database.types'

export interface SessionUser {
  id: string
  email: string
  profile: Tables<'profiles'>
  /** Preenchido apenas quando o usuário é motorista. */
  driverId: string | null
}

/**
 * Sessão do request atual.
 *
 * `cache()` deduplica: layout, página e Server Actions do mesmo request
 * compartilham uma única ida ao banco.
 */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return null

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single()

  if (!profile || !profile.is_active) return null

  let driverId: string | null = null
  if (profile.role === 'driver') {
    const { data: driver } = await supabase
      .from('drivers')
      .select('id')
      .eq('profile_id', user.id)
      .is('deleted_at', null)
      .maybeSingle()
    driverId = driver?.id ?? null
  }

  return { id: user.id, email: user.email!, profile, driverId }
})

/* -------------------------------------------------------------------------- */
/*        Guards para páginas (redirecionam) e para actions (lançam erro)      */
/* -------------------------------------------------------------------------- */

/** Em Server Components: garante sessão ou manda para o login. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser()
  if (!user) redirect('/login')
  return user
}

export async function requireRole(role: UserRole): Promise<SessionUser> {
  const user = await requireUser()
  if (user.profile.role !== role) {
    redirect(user.profile.role === 'admin' ? '/dashboard' : '/motorista')
  }
  return user
}

export const requireAdmin = () => requireRole('admin')

/** Motorista sem cadastro em `drivers` não consegue operar — avise, não redirecione em loop. */
export async function requireDriver(): Promise<SessionUser & { driverId: string }> {
  const user = await requireRole('driver')
  if (!user.driverId) {
    throw new ForbiddenError(
      'Seu usuário não está vinculado a um cadastro de motorista. Procure a administração.',
    )
  }
  return user as SessionUser & { driverId: string }
}

/** Em Server Actions: lança erro (a action converte em ActionResult). */
export async function authorize(role?: UserRole): Promise<SessionUser> {
  const user = await getSessionUser()
  if (!user) throw new UnauthorizedError()
  if (role && user.profile.role !== role) throw new ForbiddenError()
  return user
}
