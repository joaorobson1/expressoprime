'use server'

import { revalidatePath } from 'next/cache'
import { action } from '@/core/action'
import { AppError, NotFoundError } from '@/core/errors'
import { ROUTES } from '@/core/constants'
import { createClient } from '@/lib/supabase/server'
import { routeDeleteSchema, routeSchema, routeUpdateSchema } from './schemas'

export const createRoute = action({
  role: 'admin',
  schema: routeSchema,
  handler: async (input) => {
    const supabase = await createClient()
    const { error } = await supabase.from('routes').insert(input)
    if (error) throw error

    revalidatePath(ROUTES.routes)
  },
})

export const updateRoute = action({
  role: 'admin',
  schema: routeUpdateSchema,
  handler: async ({ id, ...input }) => {
    const supabase = await createClient()
    const { error } = await supabase
      .from('routes')
      .update(input)
      .eq('id', id)
      .is('deleted_at', null)

    if (error) throw error

    revalidatePath(ROUTES.routes)
    revalidatePath(ROUTES.trips)
  },
})

export const deleteRoute = action({
  role: 'admin',
  schema: routeDeleteSchema,
  handler: async ({ id }) => {
    const supabase = await createClient()

    const { count } = await supabase
      .from('trips')
      .select('id', { count: 'exact', head: true })
      .eq('route_id', id)
      .is('deleted_at', null)
      .in('status', ['scheduled', 'boarding', 'in_progress'])

    if (count && count > 0) {
      throw new AppError(
        `Esta rota está em ${count} viagem(ns) ainda não finalizada(s). Conclua ou remaneje antes de excluir.`,
      )
    }

    const { data, error } = await supabase
      .from('routes')
      .update({ deleted_at: new Date().toISOString(), is_active: false })
      .eq('id', id)
      .is('deleted_at', null)
      .select('id')
      .maybeSingle()

    if (error) throw error
    if (!data) throw new NotFoundError('Rota')

    revalidatePath(ROUTES.routes)
  },
})
