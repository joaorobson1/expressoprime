'use server'

import { and, eq, isNull, sql } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { action } from '@/core/action'
import { NotFoundError } from '@/core/errors'
import { ROUTES } from '@/core/constants'
import { withUser } from '@/db'
import { passengers } from '@/db/schema'
import { passengerDeleteSchema, passengerSchema, passengerUpdateSchema } from './schemas'

export const createPassenger = action({
  role: 'admin',
  schema: passengerSchema,
  handler: async (input, { user }) => {
    const [row] = await withUser(user.id, (tx) =>
      tx
        .insert(passengers)
        .values({ ...input, created_by: user.id })
        .returning({ id: passengers.id }),
    )

    revalidatePath(ROUTES.passengers)
    return { id: row.id }
  },
})

export const updatePassenger = action({
  role: 'admin',
  schema: passengerUpdateSchema,
  handler: async ({ id, ...input }, { user }) => {
    const updated = await withUser(user.id, (tx) =>
      tx
        .update(passengers)
        .set(input)
        .where(and(eq(passengers.id, id), isNull(passengers.deleted_at)))
        .returning({ id: passengers.id }),
    )

    if (updated.length === 0) throw new NotFoundError('Passageiro')

    revalidatePath(ROUTES.passengers)
  },
})

/**
 * Exclusão lógica.
 *
 * Apagar de verdade levaria junto o histórico de viagens e a receita das
 * passagens dele — o faturamento do mês passado mudaria retroativamente.
 * Por isso a FK de `trip_passengers` é ON DELETE RESTRICT e aqui só marcamos.
 */
export const deletePassenger = action({
  role: 'admin',
  schema: passengerDeleteSchema,
  handler: async ({ id }, { user }) => {
    const deleted = await withUser(user.id, (tx) =>
      tx
        .update(passengers)
        .set({ deleted_at: sql`now()` })
        .where(and(eq(passengers.id, id), isNull(passengers.deleted_at)))
        .returning({ id: passengers.id }),
    )

    if (deleted.length === 0) throw new NotFoundError('Passageiro')

    revalidatePath(ROUTES.passengers)
  },
})
