'use server'

import { eq } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { action } from '@/core/action'
import { fail, ok, type ActionResult } from '@/core/result'
import { db, withUser } from '@/db'
import { profiles } from '@/db/schema'
import { env } from '@/env'
import { auth } from '@/lib/auth/server'
import { homeFor } from './queries'
import {
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
  setNewPasswordSchema,
  updateProfileSchema,
} from './schemas'

/**
 * Login.
 *
 * Não usa a fábrica `action()` porque é a única escrita que acontece SEM sessão.
 * O redirect final fica no cliente: `redirect()` dentro de uma action lança uma
 * exceção de controle que o try/catch da fábrica engoliria.
 */
export async function signIn(input: unknown): Promise<ActionResult<{ redirectTo: string }>> {
  const parsed = loginSchema.safeParse(input)
  if (!parsed.success) {
    const { fieldErrors } = z.flattenError(parsed.error)
    return fail('Verifique os campos destacados.', fieldErrors as Record<string, string[]>)
  }

  const { data, error } = await auth.signIn.email(parsed.data)

  // Mensagem genérica de propósito: distinguir "e-mail não existe" de "senha
  // errada" entregaria a lista de usuários a quem tentasse adivinhar.
  if (error || !data?.user) return fail('E-mail ou senha incorretos.')

  const [profile] = await db
    .select({ role: profiles.role, is_active: profiles.is_active })
    .from(profiles)
    .where(eq(profiles.auth_user_id, data.user.id))
    .limit(1)

  if (!profile || !profile.is_active) {
    await auth.signOut()
    return fail('Seu acesso não está liberado. Fale com a administração.')
  }

  revalidatePath('/', 'layout')
  return ok({ redirectTo: homeFor(profile.role) })
}

export async function signOut() {
  await auth.signOut()
  revalidatePath('/', 'layout')
  redirect('/login')
}

export async function requestPasswordReset(
  input: unknown,
): Promise<ActionResult<{ email: string }>> {
  const parsed = forgotPasswordSchema.safeParse(input)
  if (!parsed.success) return fail('Informe um e-mail válido.')

  // O e-mail com o link é enviado pelo Neon Auth. O link volta para
  // /redefinir-senha?token=… — onde a pessoa escolhe a nova senha.
  await auth.requestPasswordReset({
    email: parsed.data.email,
    redirectTo: `${env.NEXT_PUBLIC_APP_URL}/redefinir-senha`,
  })

  // Responde igual existindo ou não o e-mail — não confirma cadastros.
  return ok({ email: parsed.data.email })
}

/** Nova senha a partir do token do e-mail (pessoa deslogada). */
export async function resetPasswordWithToken(input: unknown): Promise<ActionResult<null>> {
  const parsed = setNewPasswordSchema.safeParse(input)
  if (!parsed.success) {
    const { fieldErrors, formErrors } = z.flattenError(parsed.error)
    return fail(formErrors[0] ?? 'Verifique os campos.', fieldErrors as Record<string, string[]>)
  }

  const { error } = await auth.resetPassword({
    newPassword: parsed.data.password,
    token: parsed.data.token,
  })

  if (error) return fail('O link expirou ou já foi usado. Peça um novo.')
  return ok(null)
}

/** Troca de senha pela pessoa logada (tela de perfil). */
export const updatePassword = action({
  schema: resetPasswordSchema,
  handler: async ({ currentPassword, password }) => {
    const { error } = await auth.changePassword({
      currentPassword,
      newPassword: password,
      revokeOtherSessions: true,
    })
    if (error) throw new Error('Senha atual incorreta ou nova senha inválida.')
  },
})

export const updateProfile = action({
  schema: updateProfileSchema,
  handler: async (input, { user }) => {
    await withUser(user.id, (tx) =>
      tx
        .update(profiles)
        .set({ full_name: input.full_name, phone: input.phone })
        .where(eq(profiles.id, user.id)),
    )
    revalidatePath('/perfil')
  },
})
