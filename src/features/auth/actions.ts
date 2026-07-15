'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { action } from '@/core/action'
import { fail, ok, type ActionResult } from '@/core/result'
import { env } from '@/env'
import { createClient } from '@/lib/supabase/server'
import {
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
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

  const supabase = await createClient()
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data)

  if (error) {
    // Mensagem genérica de propósito: distinguir "e-mail não existe" de
    // "senha errada" entregaria a lista de usuários a quem tentasse adivinhar.
    return fail('E-mail ou senha incorretos.')
  }

  const role = (data.user.app_metadata?.role as string | undefined) ?? 'driver'
  revalidatePath('/', 'layout')

  return ok({ redirectTo: role === 'admin' ? '/dashboard' : '/motorista' })
}

export async function signOut() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  revalidatePath('/', 'layout')
  redirect('/login')
}

export async function requestPasswordReset(
  input: unknown,
): Promise<ActionResult<{ email: string }>> {
  const parsed = forgotPasswordSchema.safeParse(input)
  if (!parsed.success) return fail('Informe um e-mail válido.')

  const supabase = await createClient()
  await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${env.NEXT_PUBLIC_APP_URL}/auth/callback?next=/redefinir-senha`,
  })

  // Responde igual existindo ou não o e-mail — não confirma cadastros.
  return ok({ email: parsed.data.email })
}

export const updatePassword = action({
  schema: resetPasswordSchema,
  handler: async ({ password }) => {
    const supabase = await createClient()
    const { error } = await supabase.auth.updateUser({ password })
    if (error) throw new Error('Não foi possível alterar a senha.')
  },
})

export const updateProfile = action({
  schema: updateProfileSchema,
  handler: async (input, { user }) => {
    const supabase = await createClient()
    const { error } = await supabase
      .from('profiles')
      .update({ full_name: input.full_name, phone: input.phone })
      .eq('id', user.id)

    if (error) throw error
    revalidatePath('/perfil')
  },
})
