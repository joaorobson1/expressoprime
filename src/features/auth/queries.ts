import 'server-only'

import { and, eq, isNull } from 'drizzle-orm'
import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import { cache } from 'react'
import { ForbiddenError, UnauthorizedError } from '@/core/errors'
import { db } from '@/db'
import { drivers, profiles } from '@/db/schema'
import { auth } from '@/lib/auth/server'
import type { Tables, UserRole } from '@/types/database.types'

export interface SessionUser {
  /** id do PROFILE (é ele que vai em created_by, notificações, auditoria). */
  id: string
  authUserId: string
  email: string
  profile: Tables<'profiles'>
  /** Preenchido apenas quando o usuário é motorista ativo. */
  driverId: string | null
}

/**
 * Sessão do request atual.
 *
 * O Neon Auth diz QUEM é a pessoa; `profiles` diz O QUE ela pode fazer. O papel
 * vive só na tabela — uma fonte única, sem risco de o cookie dizer "admin" e o
 * banco dizer "motorista".
 *
 * `cache()` deduplica: layout, página e Server Actions do mesmo request
 * compartilham uma única ida ao banco.
 */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  // Sessão é sempre do request: marca a página como dinâmica ANTES de ler os
  // cookies (sem isso o build tenta pré-renderizar e o Neon Auth loga erro).
  await connection()
  const { data } = await auth.getSession()
  const authUser = data?.user
  if (!authUser) return null

  const [profile] = await db
    .select()
    .from(profiles)
    .where(eq(profiles.auth_user_id, authUser.id))
    .limit(1)

  // Sem profile (conta criada fora do app) ou desativado: sem acesso.
  if (!profile || !profile.is_active) return null

  let driverId: string | null = null
  if (profile.role === 'driver') {
    const [driver] = await db
      .select({ id: drivers.id })
      .from(drivers)
      .where(
        and(eq(drivers.profile_id, profile.id), isNull(drivers.deleted_at), eq(drivers.is_active, true)),
      )
      .limit(1)
    driverId = driver?.id ?? null
  }

  return { id: profile.id, authUserId: authUser.id, email: profile.email, profile, driverId }
})

export const homeFor = (role: UserRole) => (role === 'admin' ? '/dashboard' : '/motorista')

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
  if (user.profile.role !== role) redirect(homeFor(user.profile.role))
  return user
}

export const requireAdmin = () => requireRole('admin')

/** Motorista sem cadastro em `drivers` não consegue operar — avise, não redirecione em loop. */
export async function requireDriver(): Promise<SessionUser & { driverId: string }> {
  const user = await requireRole('driver')
  if (!user.driverId) {
    throw new ForbiddenError(
      'Seu usuário não está vinculado a um cadastro de motorista ativo. Procure a administração.',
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
