import 'server-only'

import { paginate, rangeOf, type ListParams, type Paginated } from '@/core/pagination'
import { createClient } from '@/lib/supabase/server'
import type { Tables } from '@/types/database.types'

export type Route = Tables<'routes'>

export const ROUTE_SORTS = ['origin_city', 'destination_city', 'default_price', 'created_at'] as const

export async function listRoutes(params: ListParams): Promise<Paginated<Route>> {
  const supabase = await createClient()

  let query = supabase.from('routes').select('*', { count: 'exact' }).is('deleted_at', null)

  if (params.search) {
    const term = params.search.replace(/[%,()]/g, '')
    query = query.or(`origin_city.ilike.%${term}%,destination_city.ilike.%${term}%`)
  }

  if (params.filters.status === 'active') query = query.eq('is_active', true)
  if (params.filters.status === 'inactive') query = query.eq('is_active', false)

  query = params.sort
    ? query.order(params.sort, { ascending: params.dir === 'asc' })
    : query.order('origin_city', { ascending: true })

  const [from, to] = rangeOf(params)
  const { data, count, error } = await query.range(from, to)

  if (error) throw error
  return paginate(data ?? [], count ?? 0, params)
}

export async function listActiveRoutes(): Promise<Route[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('routes')
    .select('*')
    .is('deleted_at', null)
    .eq('is_active', true)
    .order('origin_city')

  if (error) throw error
  return data
}
