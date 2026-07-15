import { z } from 'zod'
import { moneySchema, optionalText, requiredText, uuidSchema } from '@/lib/validators'

export const transactionTypeSchema = z.enum(['income', 'expense'])

export const transactionSchema = z.object({
  type: transactionTypeSchema,
  category_id: uuidSchema,
  description: requiredText('a descrição'),
  amount: moneySchema.refine((v) => v > 0, 'O valor deve ser maior que zero.'),
  occurred_on: z.string().min(1, 'Informe a data.'),
  payment_method: z.enum(['pix', 'cash', 'card', 'pending']).nullable().default(null),
  /** Vincular a uma viagem permite apurar o resultado dela isoladamente. */
  trip_id: uuidSchema.nullable().default(null),
  is_settled: z.boolean().default(true),
})

export const transactionUpdateSchema = transactionSchema.extend({ id: uuidSchema })
export const transactionDeleteSchema = z.object({ id: uuidSchema })

export const categorySchema = z.object({
  name: requiredText('o nome da categoria'),
  type: transactionTypeSchema,
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Cor inválida.')
    .default('#64748b'),
  icon: optionalText,
})

export const categoryUpdateSchema = categorySchema.extend({ id: uuidSchema })
export const categoryDeleteSchema = z.object({ id: uuidSchema })

export type TransactionInput = z.input<typeof transactionSchema>
export type CategoryInput = z.input<typeof categorySchema>
