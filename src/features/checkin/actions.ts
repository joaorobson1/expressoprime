'use server'

import { and, eq, isNull } from 'drizzle-orm'
import { z } from 'zod'
import { action } from '@/core/action'
import { ForbiddenError, NotFoundError } from '@/core/errors'
import { db } from '@/db'
import { trips } from '@/db/schema'
import { actorOf } from '@/features/trips/access'

/**
 * Resolve o código curto da viagem (EP-XXXXX) lido do QR Code.
 *
 * O QR guarda o CÓDIGO, não uma URL. Assim ele continua válido se o domínio
 * mudar — e o mesmo QR impresso no manifesto serve para o ano inteiro.
 *
 * Sem RLS, a checagem é explícita: o motorista só abre viagem atribuída a ele.
 */
export const resolveTripByCode = action({
  schema: z.object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      // Aceita tanto "EP-4F7K2" quanto "4F7K2" digitado à mão.
      .transform((value) => (value.startsWith('EP-') ? value : `EP-${value}`)),
  }),
  handler: async ({ code }, { user }) => {
    const actor = actorOf(user)

    const [trip] = await db
      .select({ id: trips.id, driver_id: trips.driver_id })
      .from(trips)
      .where(and(eq(trips.code, code), isNull(trips.deleted_at)))
      .limit(1)

    if (!trip) throw new NotFoundError('Viagem')
    if (actor.kind === 'driver' && trip.driver_id !== actor.driverId) {
      throw new ForbiddenError('Esta viagem não está atribuída a você.')
    }

    return { id: trip.id }
  },
})
