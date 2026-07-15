import { z } from 'zod'
import { optionalCpfSchema, optionalText, phoneSchema, requiredText, uuidSchema } from '@/lib/validators'

const driverBase = z.object({
  full_name: requiredText('o nome completo'),
  phone: phoneSchema,
  cpf: optionalCpfSchema,
  birth_date: z
    .string()
    .trim()
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .default(null),
  cnh_number: optionalText,
  cnh_category: optionalText,
  cnh_expires_at: z
    .string()
    .trim()
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .default(null),
  notes: optionalText,
  is_active: z.boolean().default(true),
})

/**
 * Criar um motorista cria um USUÁRIO no Auth — por isso e-mail e senha só
 * aparecem aqui. Na edição eles não são tocados (trocar e-mail de login é
 * outra operação, com outro fluxo de confirmação).
 */
export const driverCreateSchema = driverBase.extend({
  email: z.email('Informe um e-mail válido.').trim().toLowerCase(),
  password: z.string().min(8, 'A senha deve ter ao menos 8 caracteres.'),
})

export const driverUpdateSchema = driverBase.extend({ id: uuidSchema })

export const driverDeleteSchema = z.object({ id: uuidSchema })

export const driverResetPasswordSchema = z.object({
  id: uuidSchema,
  password: z.string().min(8, 'A senha deve ter ao menos 8 caracteres.'),
})

export type DriverCreateInput = z.input<typeof driverCreateSchema>
export type DriverUpdateInput = z.input<typeof driverUpdateSchema>
