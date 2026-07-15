import 'server-only'

import { paginate, rangeOf, type ListParams, type Paginated } from '@/core/pagination'
import { createClient } from '@/lib/supabase/server'
import type { Tables } from '@/types/database.types'

export type Vehicle = Tables<'vehicles'>

export const VEHICLE_SORTS = ['plate', 'model', 'capacity', 'created_at'] as const

export async function listVehicles(params: ListParams): Promise<Paginated<Vehicle>> {
  const supabase = await createClient()

  let query = supabase.from('vehicles').select('*', { count: 'exact' }).is('deleted_at', null)

  if (params.search) {
    const term = params.search.replace(/[%,()]/g, '')
    query = query.or(
      `plate.ilike.%${term}%,brand.ilike.%${term}%,model.ilike.%${term}%`,
    )
  }

  if (params.filters.status === 'active') query = query.eq('is_active', true)
  if (params.filters.status === 'inactive') query = query.eq('is_active', false)

  query = params.sort
    ? query.order(params.sort, { ascending: params.dir === 'asc' })
    : query.order('plate', { ascending: true })

  const [from, to] = rangeOf(params)
  const { data, count, error } = await query.range(from, to)

  if (error) throw error
  return paginate(data ?? [], count ?? 0, params)
}

/** Veículos disponíveis para vincular a uma viagem. */
export async function listActiveVehicles(): Promise<Vehicle[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('vehicles')
    .select('*')
    .is('deleted_at', null)
    .eq('is_active', true)
    .order('plate')

  if (error) throw error
  return data
}
