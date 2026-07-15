import { z } from 'zod'

export const loginSchema = z.object({
  email: z.email('Informe um e-mail válido.').trim().toLowerCase(),
  password: z.string().min(6, 'A senha deve ter ao menos 6 caracteres.'),
})

export const forgotPasswordSchema = z.object({
  email: z.email('Informe um e-mail válido.').trim().toLowerCase(),
})

export const resetPasswordSchema = z
  .object({
    password: z.string().min(8, 'A senha deve ter ao menos 8 caracteres.'),
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'As senhas não coincidem.',
    path: ['confirmPassword'],
  })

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
export type UpdateProfileInput = z.input<typeof updateProfileSchema>
