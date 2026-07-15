import { z } from 'zod'
import { optionalCpfSchema, optionalText, phoneSchema, requiredText, uuidSchema } from '@/lib/validators'

/**
 * Contrato único: este schema valida no formulário (React Hook Form) E dentro
 * da Server Action. Uma regra só existe num lugar.
 */
export const passengerSchema = z.object({
  full_name: requiredText('o nome completo'),
  phone: phoneSchema,
  cpf: optionalCpfSchema,
  city: requiredText('a cidade'),
  address: optionalText,
  notes: optionalText,
})

export const passengerUpdateSchema = passengerSchema.extend({
  id: uuidSchema,
})

export const passengerDeleteSchema = z.object({ id: uuidSchema })

export type PassengerInput = z.input<typeof passengerSchema>
export type PassengerOutput = z.output<typeof passengerSchema>
