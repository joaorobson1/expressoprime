import { z } from 'zod'
import {
  moneySchema,
  optionalDecimal,
  optionalInt,
  requiredText,
  uuidSchema,
} from '@/lib/validators'

const stateSchema = z
  .string()
  .trim()
  .toUpperCase()
  .length(2, 'Use a sigla do estado (ex.: MG).')

export const routeSchema = z
  .object({
    origin_city: requiredText('a cidade de origem'),
    origin_state: stateSchema,
    destination_city: requiredText('a cidade de destino'),
    destination_state: stateSchema,
    distance_km: optionalDecimal(0, 10_000, 'Distância inválida.'),
    duration_minutes: optionalInt(0, 10_000, 'Duração inválida.'),
    default_price: moneySchema.default(0),
    is_active: z.boolean().default(true),
  })
  // Uma rota de uma cidade para ela mesma passaria em todas as validações de
  // campo — e o banco a rejeitaria com um erro incompreensível para o usuário.
  .refine(
    (r) =>
      r.origin_city.toLowerCase() !== r.destination_city.toLowerCase() ||
      r.origin_state !== r.destination_state,
    {
      message: 'A origem e o destino não podem ser a mesma cidade.',
      path: ['destination_city'],
    },
  )

export const routeUpdateSchema = z.intersection(routeSchema, z.object({ id: uuidSchema }))
export const routeDeleteSchema = z.object({ id: uuidSchema })

export type RouteInput = z.input<typeof routeSchema>
