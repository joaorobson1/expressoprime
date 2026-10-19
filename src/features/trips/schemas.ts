import { z } from 'zod'
import { localDateTimeToISO } from '@/lib/formatters'
import { moneySchema, optionalCpfSchema, optionalText, phoneSchema, requiredText, uuidSchema } from '@/lib/validators'

/**
 * `<input type="datetime-local">` devolve "2026-07-13T07:30": hora de Brasília,
 * sem fuso. O schema também roda na Server Action, e o servidor está em UTC:
 * `new Date(v)` ali gravaria a partida 3 horas adiantada. Por isso a conversão
 * fixa o fuso de Brasília explicitamente.
 */
const departureSchema = z
  .string()
  .min(1, 'Informe a data e a hora da partida.')
  .refine((v) => !Number.isNaN(new Date(v).getTime()), 'Data e hora inválidas.')
  .transform(localDateTimeToISO)

export const tripStatusSchema = z.enum([
  'scheduled',
  'boarding',
  'in_progress',
  'completed',
  'cancelled',
])

export const tripSchema = z.object({
  route_id: uuidSchema,
  vehicle_id: uuidSchema,
  driver_id: uuidSchema,
  departure_at: departureSchema,
  notes: optionalText,
})

export const tripUpdateSchema = tripSchema.extend({
  id: uuidSchema,
  status: tripStatusSchema,
})

export const tripDeleteSchema = z.object({ id: uuidSchema })

export const tripStatusUpdateSchema = z.object({
  id: uuidSchema,
  status: tripStatusSchema,
})

/* -------------------------------------------------------------------------- */
/*                          Passageiro dentro da viagem                        */
/* -------------------------------------------------------------------------- */

export const paymentMethodSchema = z.enum(['pix', 'cash', 'card', 'pending'])

/** Cadastro + venda numa tacada. O RPC `add_passenger_to_trip` deduplica por CPF. */
export const addTripPassengerSchema = z.object({
  trip_id: uuidSchema,
  full_name: requiredText('o nome do passageiro'),
  phone: phoneSchema,
  cpf: optionalCpfSchema,
  city: requiredText('a cidade'),
  address: optionalText,
  price: moneySchema,
  payment_method: paymentMethodSchema.default('pending'),
  pickup_point: optionalText,
  notes: optionalText,
})

/** Edição da VENDA (preço, pagamento) — não do cadastro do passageiro. */
export const updateTripPassengerSchema = z.object({
  id: uuidSchema,
  price: moneySchema,
  payment_method: paymentMethodSchema,
  pickup_point: optionalText,
  notes: optionalText,
})

export const removeTripPassengerSchema = z.object({ id: uuidSchema })

export const boardingStatusSchema = z.enum(['pending', 'boarded', 'absent', 'cancelled'])

export const setBoardingSchema = z.object({
  trip_passenger_id: uuidSchema,
  status: boardingStatusSchema,
  /** Chave de idempotência gerada no dispositivo — reenvio da fila offline não duplica. */
  client_event_id: z.uuid().optional(),
  method: z.enum(['manual', 'qrcode']).default('manual'),
})

export type TripInput = z.input<typeof tripSchema>
export type TripUpdateInput = z.input<typeof tripUpdateSchema>
export type AddTripPassengerInput = z.input<typeof addTripPassengerSchema>
export type UpdateTripPassengerInput = z.input<typeof updateTripPassengerSchema>
