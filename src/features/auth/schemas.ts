import { z } from 'zod'

export const loginSchema = z.object({
  email: z.email('Informe um e-mail válido.').trim().toLowerCase(),
  password: z.string().min(6, 'A senha deve ter ao menos 6 caracteres.'),
})

export const forgotPasswordSchema = z.object({
  email: z.email('Informe um e-mail válido.').trim().toLowerCase(),
})

const newPasswordFields = {
  password: z.string().min(8, 'A senha deve ter ao menos 8 caracteres.'),
  confirmPassword: z.string(),
}

const passwordsMatch = {
  check: (d: { password: string; confirmPassword: string }) => d.password === d.confirmPassword,
  params: { message: 'As senhas não coincidem.', path: ['confirmPassword'] },
}

/** Troca de senha estando logado (exige a senha atual). */
export const resetPasswordSchema = z
  .object({ currentPassword: z.string().min(1, 'Informe a senha atual.'), ...newPasswordFields })
  .refine(passwordsMatch.check, passwordsMatch.params)

/** Nova senha pelo link do e-mail (token de redefinição). */
export const setNewPasswordSchema = z
  .object({ token: z.string().min(1, 'Link inválido.'), ...newPasswordFields })
  .refine(passwordsMatch.check, passwordsMatch.params)

export const updateProfileSchema = z.object({
  full_name: z.string().trim().min(2, 'Informe o nome completo.'),
  phone: z
    .string()
    .trim()
    .transform((v) => v.replace(/\D/g, ''))
    .refine((v) => v === '' || v.length >= 10, 'Telefone inválido.')
    .transform((v) => (v === '' ? null : v))
    .nullable(),
})

export type LoginInput = z.input<typeof loginSchema>
export type ForgotPasswordInput = z.input<typeof forgotPasswordSchema>
export type ResetPasswordInput = z.input<typeof resetPasswordSchema>
export type SetNewPasswordInput = z.input<typeof setNewPasswordSchema>
export type UpdateProfileInput = z.input<typeof updateProfileSchema>
