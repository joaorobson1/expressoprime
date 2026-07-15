import 'server-only'

import { paginate, rangeOf, type ListParams, type Paginated } from '@/core/pagination'
import { createClient } from '@/lib/supabase/server'
import { onlyDigits } from '@/lib/formatters'
import type { Tables } from '@/types/database.types'

export type Passenger = Tables<'passengers'>

/** Colunas que a UI pode ordenar. Sem essa lista, `?sort=` viraria injeção na query. */
export const PASSENGER_SORTS = ['full_name', 'city', 'created_at'] as const

export async function listPassengers(params: ListParams): Promise<Paginated<Passenger>> {
  const supabase = await createClient()

  let query = supabase
    .from('passengers')
    .select('*', { count: 'exact' })
    .is('deleted_at', null)

  if (params.search) {
    // Busca por nome OU telefone OU CPF numa tacada. Se o termo tem dígitos,
    // procuramos também pelo número cru — o usuário digita "38 99999" com máscara.
    const term = params.search.replace(/[%,()]/g, '')
    const digits = onlyDigits(term)

    const conditions = [`full_name.ilike.%${term}%`, `city.ilike.%${term}%`]
    if (digits.length >= 3) {
      conditions.push(`phone.ilike.%${digits}%`, `cpf.ilike.%${digits}%`)
    }

    query = query.or(conditions.join(','))
  }

  if (params.filters.city) {
    query = query.ilike('city', params.filters.city)
  }

  query = params.sort
    ? query.order(params.sort, { ascending: params.dir === 'asc' })
    : query.order('created_at', { ascending: false })

  const [from, to] = rangeOf(params)
  const { data, count, error } = await query.range(from, to)

  if (error) throw error
  return paginate(data ?? [], count ?? 0, params)
}

export async function getPassenger(id: string): Promise<Passenger | null> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('passengers')
    .select('*')
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle()

  return data
}

/** Cidades distintas — alimenta o filtro da listagem. */
export async function listPassengerCities(): Promise<string[]> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('passengers')
    .select('city')
    .is('deleted_at', null)
    .order('city')

  return [...new Set((data ?? []).map((r) => r.city))]
}
