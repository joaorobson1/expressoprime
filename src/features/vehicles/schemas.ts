import { z } from 'zod'
import { optionalInt, optionalText, plateSchema, requiredText, uuidSchema } from '@/lib/validators'

export const vehicleSchema = z.object({
  plate: plateSchema,
  brand: requiredText('a marca'),
  model: requiredText('o modelo'),
  year: optionalInt(1950, new Date().getFullYear() + 1, 'Ano inválido.'),
  color: optionalText,
  capacity: z
    .number({ message: 'Informe a lotação.' })
    .int('A lotação deve ser um número inteiro.')
    .min(1, 'A lotação deve ser ao menos 1.')
    .max(100, 'Lotação acima do permitido.'),
  renavam: optionalText,
  chassis: optionalText,
  notes: optionalText,
  is_active: z.boolean().default(true),
})

export const vehicleUpdateSchema = vehicleSchema.extend({ id: uuidSchema })
export const vehicleDeleteSchema = z.object({ id: uuidSchema })

export type VehicleInput = z.input<typeof vehicleSchema>
