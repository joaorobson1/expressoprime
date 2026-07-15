import 'server-only'

import { createClient } from '@/lib/supabase/server'
import type { Views } from '@/types/database.types'

export type DashboardStats = Views<'v_dashboard_admin'>

/** Todos os cards do topo numa única query — a view já agrega tudo. */
export async function getDashboardStats(): Promise<DashboardStats> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('v_dashboard_admin').select('*').single()

  if (error) throw error
  return data
}

/** Próximas viagens (as 5 mais próximas ainda não concluídas). */
export async function getUpcomingTrips(limit = 5) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('v_trip_details')
    .select('*')
    .in('status', ['scheduled', 'boarding', 'in_progress'])
    .gte('departure_at', new Date(Date.now() - 12 * 3600_000).toISOString())
    .order('departure_at', { ascending: true })
    .limit(limit)

  if (error) throw error
  return data
}

/** Série mensal de receita/despesa/lucro para os gráficos. */
export async function getMonthlySeries(months = 6) {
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
