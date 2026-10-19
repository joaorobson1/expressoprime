'use server'

import { and, count, eq, inArray, isNull, sql } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { action } from '@/core/action'
import { AppError, NotFoundError } from '@/core/errors'
import { ROUTES } from '@/core/constants'
import { withUser } from '@/db'
import { trips, vehicles } from '@/db/schema'
import { vehicleDeleteSchema, vehicleSchema, vehicleUpdateSchema } from './schemas'

export const createVehicle = action({
  role: 'admin',
  schema: vehicleSchema,
  handler: async (input, { user }) => {
    await withUser(user.id, (tx) => tx.insert(vehicles).values(input))

    revalidatePath(ROUTES.vehicles)
  },
})

export const updateVehicle = action({
  role: 'admin',
  schema: vehicleUpdateSchema,
  handler: async ({ id, ...input }, { user }) => {
    const updated = await withUser(user.id, (tx) =>
      tx
        .update(vehicles)
        .set(input)
        .where(and(eq(vehicles.id, id), isNull(vehicles.deleted_at)))
        .returning({ id: vehicles.id }),
    )

    if (updated.length === 0) throw new NotFoundError('Veículo')

    revalidatePath(ROUTES.vehicles)
    revalidatePath(ROUTES.trips)
  },
})

export const deleteVehicle = action({
  role: 'admin',
  schema: vehicleDeleteSchema,
  handler: async ({ id }, { user }) => {
    await withUser(user.id, async (tx) => {
      // Um veículo com viagem não finalizada não pode sumir: a viagem ficaria
      // sem carro. A FK é ON DELETE RESTRICT, mas o soft delete passaria por
      // ela — daí a checagem explícita, na mesma transação da exclusão.
      const [{ open }] = await tx
        .select({ open: count() })
        .from(trips)
        .where(
          and(
            eq(trips.vehicle_id, id),
            isNull(trips.deleted_at),
            inArray(trips.status, ['scheduled', 'boarding', 'in_progress']),
          ),
        )

      if (open > 0) {
        throw new AppError(
          `Este veículo está em ${open} viagem(ns) ainda não finalizada(s). Conclua ou remaneje antes de excluir.`,
        )
      }

      const deleted = await tx
        .update(vehicles)
        .set({ deleted_at: sql`now()`, is_active: false })
        .where(and(eq(vehicles.id, id), isNull(vehicles.deleted_at)))
        .returning({ id: vehicles.id })

      if (deleted.length === 0) throw new NotFoundError('Veículo')
    })

    revalidatePath(ROUTES.vehicles)
  },
})
