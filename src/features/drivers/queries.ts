import 'server-only'

import { paginate, rangeOf, type ListParams, type Paginated } from '@/core/pagination'
import { createClient } from '@/lib/supabase/server'
import type { Views } from '@/types/database.types'

export type Driver = Views<'v_driver_details'>

export const DRIVER_SORTS = ['full_name', 'cnh_expires_at', 'created_at'] as const

export async function listDrivers(params: ListParams): Promise<Paginated<Driver>> {
  const supabase = await createClient()

  let query = supabase.from('v_driver_details').select('*', { count: 'exact' })

  if (params.search) {
    const term = params.search.replace(/[%,()]/g, '')
    query = query.or(`full_name.ilike.%${term}%,email.ilike.%${term}%,cpf.ilike.%${term}%`)
  }

  if (params.filters.status === 'active') query = query.eq('is_active', true)
  if (params.filters.status === 'inactive') query = query.eq('is_active', false)
  if (params.filters.status === 'cnh') query = query.eq('cnh_expired', true)

  query = params.sort
    ? query.order(params.sort, { ascending: params.dir === 'asc' })
    : query.order('full_name', { ascending: true })

  const [from, to] = rangeOf(params)
  const { data, count, error } = await query.range(from, to)

  if (error) throw error
  return paginate(data ?? [], count ?? 0, params)
}

/** Motoristas que podem receber uma viagem. */
export async function listActiveDrivers(): Promise<Driver[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('v_driver_details')
    .select('*')
    .eq('is_active', true)
    .order('full_name')

  if (error) throw error
  return data
}
