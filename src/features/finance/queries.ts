import 'server-only'

import { paginate, rangeOf, type ListParams, type Paginated } from '@/core/pagination'
import { createClient } from '@/lib/supabase/server'
import type { Tables, Views } from '@/types/database.types'
import { transactionTypeSchema } from './schemas'

export type Category = Tables<'categories'>
export type MonthlyPoint = Views<'v_financial_monthly'>
export type CategoryPoint = Views<'v_financial_by_category'>

/** Lançamento com o nome/cor da categoria já resolvidos. */
export interface TransactionRow extends Tables<'transactions'> {
  category_name: string
  category_color: string
}

export const TRANSACTION_SORTS = ['occurred_on', 'amount', 'description'] as const

export async function listCategories(): Promise<Category[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('categories')
    .select('*')
    .order('type')
    .order('name')

  if (error) throw error
  return data
}

export async function listTransactions(
  params: ListParams,
): Promise<Paginated<TransactionRow>> {
  const supabase = await createClient()

  let query = supabase
    .from('transactions')
    .select('*', { count: 'exact' })
    .is('deleted_at', null)

  if (params.search) {
    const term = params.search.replace(/[%,()]/g, '')
    query = query.ilike('description', `%${term}%`)
  }

  const type = transactionTypeSchema.safeParse(params.filters.type)
  if (type.success) query = query.eq('type', type.data)

  if (params.filters.category) query = query.eq('category_id', params.filters.category)
  if (params.filters.from) query = query.gte('occurred_on', params.filters.from)
  if (params.filters.to) query = query.lte('occurred_on', params.filters.to)

  query = params.sort
    ? query.order(params.sort, { ascending: params.dir === 'asc' })
    : query.order('occurred_on', { ascending: false }).order('created_at', { ascending: false })

  const [from, to] = rangeOf(params)
  const { data, count, error } = await query.range(from, to)

  if (error) throw error

  // Resolvemos a categoria em memória: são ~13 registros, um join embutido do
  // PostgREST custaria mais do que este Map.
  const categories = await listCategories()
  const byId = new Map(categories.map((c) => [c.id, c]))

  const rows: TransactionRow[] = (data ?? []).map((t) => ({
    ...t,
    category_name: byId.get(t.category_id)?.name ?? '—',
    category_color: byId.get(t.category_id)?.color ?? '#64748b',
  }))

  return paginate(rows, count ?? 0, params)
}

/** Série mensal (receita, despesa, lucro) para o gráfico de barras. */
export async function getMonthlySeries(months = 6): Promise<MonthlyPoint[]> {
  const supabase = await createClient()

  const since = new Date()
  since.setMonth(since.getMonth() - (months - 1))
  since.setDate(1)

  const { data, error } = await supabase
    .from('v_financial_monthly')
    .select('*')
    .gte('month', since.toISOString().slice(0, 10))
    .order('month', { ascending: true })

  if (error) throw error
  return data
}

/** Composição das despesas do mês corrente (gráfico de rosca). */
export async function getExpenseBreakdown(): Promise<CategoryPoint[]> {
  const supabase = await createClient()

  const monthStart = new Date()
  monthStart.setDate(1)

  const { data, error } = await supabase
    .from('v_financial_by_category')
    .select('*')
    .eq('type', 'expense')
    .gte('month', monthStart.toISOString().slice(0, 10))
    .order('total', { ascending: false })

  if (error) throw error
  return data
}

export async function getFinanceSummary() {
  const supabase = await createClient()
  const { data, error } = await supabase.from('v_dashboard_admin').select('*').single()

  if (error) throw error
  return data
}

/** Viagens recentes — para vincular uma despesa (combustível, pedágio) a uma delas. */
export async function listRecentTripsForSelect(limit = 50) {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('v_trip_details')
    .select('id, code, route_name, departure_at')
    .order('departure_at', { ascending: false })
    .limit(limit)

  if (error) throw error
  return data
}
