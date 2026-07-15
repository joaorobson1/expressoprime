'use server'

import { revalidatePath } from 'next/cache'
import { action } from '@/core/action'
import { NotFoundError } from '@/core/errors'
import { ROUTES } from '@/core/constants'
import { createClient } from '@/lib/supabase/server'
import { passengerDeleteSchema, passengerSchema, passengerUpdateSchema } from './schemas'

export const createPassenger = action({
  role: 'admin',
  schema: passengerSchema,
  handler: async (input, { user }) => {
    const supabase = await createClient()

    const { data, error } = await supabase
      .from('passengers')
      .insert({ ...input, created_by: user.id })
      .select('id')
      .single()

    if (error) throw error

    revalidatePath(ROUTES.passengers)
    return { id: data.id }
  },
})

export const updatePassenger = action({
  role: 'admin',
  schema: passengerUpdateSchema,
  handler: async ({ id, ...input }) => {
    const supabase = await createClient()

    const { error } = await supabase
      .from('passengers')
      .update(input)
      .eq('id', id)
      .is('deleted_at', null)

    if (error) throw error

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
  handler: async ({ id }) => {
    const supabase = await createClient()

    const { data, error } = await supabase
      .from('passengers')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', id)
      .is('deleted_at', null)
      .select('id')
      .maybeSingle()

    if (error) throw error
    if (!data) throw new NotFoundError('Passageiro')

    revalidatePath(ROUTES.passengers)
  },
})
