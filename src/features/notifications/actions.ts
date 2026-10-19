'use server'

import { and, desc, eq, isNull, sql } from 'drizzle-orm'
import { z } from 'zod'
import { action } from '@/core/action'
import { db, withUser } from '@/db'
import { notifications } from '@/db/schema'
import type { Tables } from '@/types/database.types'

export type Notification = Tables<'notifications'>

/**
 * Notificações são SEMPRE da sessão: o `user_id` vem do servidor, nunca do
 * cliente. Sem RLS, este filtro é a única coisa que impede alguém de ler ou
 * marcar a caixa de outra pessoa.
 */

/** As 20 mais recentes da caixa de quem está logado (o sino consulta isto). */
export const listMyNotifications = action({
  schema: z.void(),
  handler: async (_input, { user }): Promise<Notification[]> =>
    db
      .select()
      .from(notifications)
      .where(eq(notifications.user_id, user.id))
      .orderBy(desc(notifications.created_at))
      .limit(20),
})

export const markNotificationRead = action({
  schema: z.object({ id: z.uuid() }),
  handler: async ({ id }, { user }) => {
    await withUser(user.id, (tx) =>
      tx
        .update(notifications)
        .set({ read_at: sql`now()` })
        .where(
          and(
            eq(notifications.id, id),
            eq(notifications.user_id, user.id),
            isNull(notifications.read_at),
          ),
        ),
    )
  },
})

export const markAllNotificationsRead = action({
  schema: z.void(),
  handler: async (_input, { user }) => {
    await withUser(user.id, (tx) =>
      tx
        .update(notifications)
        .set({ read_at: sql`now()` })
        .where(and(eq(notifications.user_id, user.id), isNull(notifications.read_at))),
    )
  },
})
