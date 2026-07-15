'use server'

import { revalidatePath } from 'next/cache'
import { action } from '@/core/action'
import { ROUTES } from '@/core/constants'
import { AppError, NotFoundError } from '@/core/errors'
import { createClient } from '@/lib/supabase/server'
import {
  addTripPassengerSchema,
  removeTripPassengerSchema,
  setBoardingSchema,
  tripDeleteSchema,
  tripSchema,
  tripStatusUpdateSchema,
  tripUpdateSchema,
  updateTripPassengerSchema,
} from './schemas'

/* -------------------------------------------------------------------------- */
/*                                   Viagem                                    */
/* -------------------------------------------------------------------------- */

export const createTrip = action({
  role: 'admin',
  schema: tripSchema,
  handler: async (input, { user }) => {
    const supabase = await createClient()

    // `code` e `seats_total` são preenchidos pelos triggers (código curto e
    // snapshot da lotação do veículo). Não os envie daqui.
    const { data, error } = await supabase
      .from('trips')
      .insert({ ...input, created_by: user.id })
      .select('id')
      .single()

    if (error) throw error

    revalidatePath(ROUTES.trips)
    revalidatePath(ROUTES.dashboard)
    return { id: data.id }
  },
})

export const updateTrip = action({
  role: 'admin',
  schema: tripUpdateSchema,
  handler: async ({ id, ...input }) => {
    const supabase = await createClient()

    const { error } = await supabase
      .from('trips')
      .update(input)
      .eq('id', id)
      .is('deleted_at', null)

    if (error) throw error

    revalidatePath(ROUTES.trips)
    revalidatePath(ROUTES.trip(id))
    revalidatePath(ROUTES.dashboard)
  },
})

/**
 * Mudança de status.
 *
 * Ação separada do update completo porque o MOTORISTA também a executa — ele
 * inicia e encerra a própria viagem, mas não pode remarcar nem trocar o veículo.
 * Sem papel definido aqui, a RLS decide: `trips: motorista altera o status da
 * própria viagem`.
 */
export const updateTripStatus = action({
  schema: tripStatusUpdateSchema,
  handler: async ({ id, status }) => {
    const supabase = await createClient()

    const { data, error } = await supabase
      .from('trips')
      .update({ status })
      .eq('id', id)
      .is('deleted_at', null)
      .select('id')
      .maybeSingle()

    if (error) throw error
    if (!data) throw new NotFoundError('Viagem')

    revalidatePath(ROUTES.trips)
    revalidatePath(ROUTES.trip(id))
    revalidatePath(ROUTES.driverHome)
    revalidatePath(ROUTES.driverTrip(id))
    revalidatePath(ROUTES.dashboard)
  },
})

export const deleteTrip = action({
  role: 'admin',
  schema: tripDeleteSchema,
  handler: async ({ id }) => {
    const supabase = await createClient()

    const { count } = await supabase
      .from('trip_passengers')
      .select('id', { count: 'exact', head: true })
      .eq('trip_id', id)
      .neq('boarding_status', 'cancelled')

    if (count && count > 0) {
      throw new AppError(
        `Esta viagem tem ${count} passageiro(s). Cancele a viagem em vez de excluí-la — assim o histórico e o financeiro são preservados.`,
      )
    }

    const { data, error } = await supabase
      .from('trips')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', id)
      .is('deleted_at', null)
      .select('id')
      .maybeSingle()

    if (error) throw error
    if (!data) throw new NotFoundError('Viagem')

    revalidatePath(ROUTES.trips)
    revalidatePath(ROUTES.dashboard)
  },
})

/* -------------------------------------------------------------------------- */
/*                          Passageiros da viagem                              */
/* -------------------------------------------------------------------------- */

/**
 * Adiciona passageiro à viagem.
 *
 * Sem papel definido: o MOTORISTA também cadastra passageiro na estrada. A RLS
 * garante que ele só escreva na viagem dele.
 *
 * Tudo acontece dentro do RPC `add_passenger_to_trip` — uma única transação que
 * (1) encontra ou cria o passageiro, deduplicando por CPF, e (2) o vincula à
 * viagem. Em duas chamadas separadas, uma falha no meio deixaria passageiro órfão.
 * O trigger de receita cria a entrada financeira automaticamente.
 */
export const addPassengerToTrip = action({
  schema: addTripPassengerSchema,
  handler: async (input) => {
    const supabase = await createClient()

    const { data, error } = await supabase.rpc('add_passenger_to_trip', {
      p_trip_id: input.trip_id,
      p_full_name: input.full_name,
      p_phone: input.phone,
      p_city: input.city,
      p_price: input.price,
      p_payment_method: input.payment_method,
      p_cpf: input.cpf,
      p_address: input.address,
      p_notes: input.notes,
      p_pickup_point: input.pickup_point,
    })

    if (error) throw error

    revalidatePath(ROUTES.trip(input.trip_id))
    revalidatePath(ROUTES.driverTrip(input.trip_id))
    revalidatePath(ROUTES.finance)
    revalidatePath(ROUTES.dashboard)

    return { id: data.id }
  },
})

export const updateTripPassenger = action({
  role: 'admin',
  schema: updateTripPassengerSchema,
  handler: async ({ id, ...input }) => {
    const supabase = await createClient()

    const { data, error } = await supabase
      .from('trip_passengers')
      .update(input)
      .eq('id', id)
      .select('trip_id')
      .maybeSingle()

    if (error) throw error
    if (!data) throw new NotFoundError('Passageiro na viagem')

    revalidatePath(ROUTES.trip(data.trip_id))
    revalidatePath(ROUTES.finance)
  },
})

/**
 * Remove o passageiro da viagem.
 *
 * Marca como `cancelled` em vez de apagar: o assento é liberado, a receita é
 * removida pelo trigger, mas fica o registro de que a pessoa desistiu — e o
 * `checkins` guarda quem cancelou e quando.
 */
export const removeTripPassenger = action({
  role: 'admin',
  schema: removeTripPassengerSchema,
  handler: async ({ id }) => {
    const supabase = await createClient()

    const { data, error } = await supabase
      .from('trip_passengers')
      .update({ boarding_status: 'cancelled' })
      .eq('id', id)
      .select('trip_id')
      .maybeSingle()

    if (error) throw error
    if (!data) throw new NotFoundError('Passageiro na viagem')

    revalidatePath(ROUTES.trip(data.trip_id))
    revalidatePath(ROUTES.finance)
    revalidatePath(ROUTES.dashboard)
  },
})

/**
 * Check-in.
 *
 * Passa pelo RPC `set_boarding_status`, que é IDEMPOTENTE: a fila offline do
 * motorista reenvia o mesmo evento quando a rede volta, e o `client_event_id`
 * impede que o embarque seja registrado duas vezes.
 */
export const setBoardingStatus = action({
  schema: setBoardingSchema,
  handler: async (input) => {
    const supabase = await createClient()

    const { data, error } = await supabase.rpc('set_boarding_status', {
      p_trip_passenger_id: input.trip_passenger_id,
      p_status: input.status,
      p_client_event_id: input.client_event_id ?? null,
      p_method: input.method,
    })

    if (error) throw error

    revalidatePath(ROUTES.trip(data.trip_id))
    revalidatePath(ROUTES.driverTrip(data.trip_id))
    revalidatePath(ROUTES.driverCheckin(data.trip_id))

    return data
  },
})
