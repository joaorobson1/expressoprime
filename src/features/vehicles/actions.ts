'use server'

import { revalidatePath } from 'next/cache'
import { action } from '@/core/action'
import { AppError, NotFoundError } from '@/core/errors'
import { ROUTES } from '@/core/constants'
import { createClient } from '@/lib/supabase/server'
import { vehicleDeleteSchema, vehicleSchema, vehicleUpdateSchema } from './schemas'

export const createVehicle = action({
  role: 'admin',
  schema: vehicleSchema,
  handler: async (input) => {
    const supabase = await createClient()
    const { error } = await supabase.from('vehicles').insert(input)
    if (error) throw error

    revalidatePath(ROUTES.vehicles)
  },
})

export const updateVehicle = action({
  role: 'admin',
  schema: vehicleUpdateSchema,
  handler: async ({ id, ...input }) => {
    const supabase = await createClient()
    const { error } = await supabase
      .from('vehicles')
      .update(input)
      .eq('id', id)
      .is('deleted_at', null)

    if (error) throw error

    revalidatePath(ROUTES.vehicles)
    revalidatePath(ROUTES.trips)
  },
})

export const deleteVehicle = action({
  role: 'admin',
  schema: vehicleDeleteSchema,
  handler: async ({ id }) => {
    const supabase = await createClient()

    // Um veículo com viagem futura não pode sumir: a viagem ficaria sem carro.
    // A FK é ON DELETE RESTRICT, mas o soft delete passaria por ela — daí a
    // checagem explícita, com mensagem que explica o motivo.
    const { count } = await supabase
      .from('trips')
      .select('id', { count: 'exact', head: true })
      .eq('vehicle_id', id)
      .is('deleted_at', null)
      .in('status', ['scheduled', 'boarding', 'in_progress'])

    if (count && count > 0) {
      throw new AppError(
        `Este veículo está em ${count} viagem(ns) ainda não finalizada(s). Conclua ou remaneje antes de excluir.`,
      )
    }

    const { data, error } = await supabase
      .from('vehicles')
      .update({ deleted_at: new Date().toISOString(), is_active: false })
      .eq('id', id)
      .is('deleted_at', null)
      .select('id')
      .maybeSingle()

    if (error) throw error
    if (!data) throw new NotFoundError('Veículo')

    revalidatePath(ROUTES.vehicles)
  },
})
