'use server'

import { and, count, eq, inArray, isNull, sql } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { action } from '@/core/action'
import { AppError, NotFoundError } from '@/core/errors'
import { ROUTES } from '@/core/constants'
import { withUser } from '@/db'
import { routes, trips } from '@/db/schema'
import { routeDeleteSchema, routeSchema, routeUpdateSchema } from './schemas'

export const createRoute = action({
  role: 'admin',
  schema: routeSchema,
  handler: async (input, { user }) => {
    await withUser(user.id, (tx) => tx.insert(routes).values(input))

    revalidatePath(ROUTES.routes)
  },
})

export const updateRoute = action({
  role: 'admin',
  schema: routeUpdateSchema,
  handler: async ({ id, ...input }, { user }) => {
    const updated = await withUser(user.id, (tx) =>
      tx
        .update(routes)
        .set(input)
        .where(and(eq(routes.id, id), isNull(routes.deleted_at)))
        .returning({ id: routes.id }),
    )

    if (updated.length === 0) throw new NotFoundError('Rota')

    revalidatePath(ROUTES.routes)
    revalidatePath(ROUTES.trips)
  },
})

export const deleteRoute = action({
  role: 'admin',
  schema: routeDeleteSchema,
  handler: async ({ id }, { user }) => {
    await withUser(user.id, async (tx) => {
      const [{ open }] = await tx
        .select({ open: count() })
        .from(trips)
        .where(
          and(
            eq(trips.route_id, id),
            isNull(trips.deleted_at),
            inArray(trips.status, ['scheduled', 'boarding', 'in_progress']),
          ),
        )

      if (open > 0) {
        throw new AppError(
          `Esta rota está em ${open} viagem(ns) ainda não finalizada(s). Conclua ou remaneje antes de excluir.`,
        )
      }

      const deleted = await tx
        .update(routes)
        .set({ deleted_at: sql`now()`, is_active: false })
        .where(and(eq(routes.id, id), isNull(routes.deleted_at)))
        .returning({ id: routes.id })

      if (deleted.length === 0) throw new NotFoundError('Rota')
    })

    revalidatePath(ROUTES.routes)
  },
})
