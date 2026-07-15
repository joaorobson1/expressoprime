import 'server-only'

import { paginate, rangeOf, type ListParams, type Paginated } from '@/core/pagination'
import { createClient } from '@/lib/supabase/server'
import type { Views } from '@/types/database.types'
import { tripStatusSchema } from './schemas'

export type Trip = Views<'v_trip_details'>
export type TripPassenger = Views<'v_trip_passenger_details'>

export const TRIP_SORTS = ['departure_at', 'route_name', 'status', 'passengers_count'] as const

export async function listTrips(params: ListParams): Promise<Paginated<Trip>> {
  const supabase = await createClient()

  let query = supabase.from('v_trip_details').select('*', { count: 'exact' })

  if (params.search) {
    const term = params.search.replace(/[%,()]/g, '')
    query = query.or(
      `code.ilike.%${term}%,route_name.ilike.%${term}%,driver_name.ilike.%${term}%,vehicle_plate.ilike.%${term}%`,
    )
  }

  // O filtro vem da URL — só entra na query se for de fato um status válido.
  const status = tripStatusSchema.safeParse(params.filters.status)
  if (status.success) query = query.eq('status', status.data)

  if (params.filters.driver) query = query.eq('driver_id', params.filters.driver)
  if (params.filters.from) query = query.gte('departure_at', `${params.filters.from}T00:00:00`)
  if (params.filters.to) query = query.lte('departure_at', `${params.filters.to}T23:59:59`)

  query = params.sort
    ? query.order(params.sort, { ascending: params.dir === 'asc' })
    : query.order('departure_at', { ascending: false })

  const [from, to] = rangeOf(params)
  const { data, count, error } = await query.range(from, to)

  if (error) throw error
  return paginate(data ?? [], count ?? 0, params)
}

export async function getTrip(id: string): Promise<Trip | null> {
  const supabase = await createClient()
  const { data } = await supabase.from('v_trip_details').select('*').eq('id', id).maybeSingle()
  return data
}

/**
 * Lista de embarque.
 *
 * Cancelados ficam por último, mas continuam visíveis: o motorista precisa
 * saber que a pessoa desistiu, senão fica esperando por ela na rodoviária.
 */
export async function listTripPassengers(tripId: string): Promise<TripPassenger[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('v_trip_passenger_details')
    .select('*')
    .eq('trip_id', tripId)
    .order('boarding_status', { ascending: true })
    .order('full_name', { ascending: true })

  if (error) throw error

  return [...data].sort((a, b) => {
    const aCancelled = a.boarding_status === 'cancelled' ? 1 : 0
    const bCancelled = b.boarding_status === 'cancelled' ? 1 : 0
    if (aCancelled !== bCancelled) return aCancelled - bCancelled
    return a.full_name.localeCompare(b.full_name, 'pt-BR')
  })
}

/** Viagens do motorista logado (a RLS já restringe; a query só ordena). */
export async function listDriverTrips(limit?: number): Promise<Trip[]> {
  const supabase = await createClient()

  let query = supabase
    .from('v_trip_details')
    .select('*')
    .order('departure_at', { ascending: false })

  if (limit) query = query.limit(limit)

  const { data, error } = await query
  if (error) throw error
  return data
}

/** Próxima viagem do motorista: a mais próxima que ainda não terminou. */
export async function getNextDriverTrip(): Promise<Trip | null> {
  const supabase = await createClient()

  const { data } = await supabase
    .from('v_trip_details')
    .select('*')
    .in('status', ['scheduled', 'boarding', 'in_progress'])
    // Uma viagem que partiu há 3h ainda é "a atual" — não pule para a de amanhã.
    .gte('departure_at', new Date(Date.now() - 12 * 3600_000).toISOString())
    .order('departure_at', { ascending: true })
    .limit(1)
    .maybeSingle()

  return data
}
