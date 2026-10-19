import 'server-only'

import { and, asc, gte, inArray } from 'drizzle-orm'
import { db } from '@/db'
import { vDashboardAdmin, vTripDetails } from '@/db/schema'
import { getMonthlySeries as getFinanceMonthlySeries, type MonthlyPoint } from '@/features/finance/queries'
import type { Views } from '@/types/database.types'

export type DashboardStats = Views<'v_dashboard_admin'>
export type UpcomingTrip = Views<'v_trip_details'>

/** Todos os cards do topo numa única query — a view já agrega tudo. */
export async function getDashboardStats(): Promise<DashboardStats> {
  const [row] = await db.select().from(vDashboardAdmin)
  return row!
}

/** Próximas viagens (as 5 mais próximas ainda não concluídas). */
export async function getUpcomingTrips(limit = 5): Promise<UpcomingTrip[]> {
  return db
    .select()
    .from(vTripDetails)
    .where(
      and(
        inArray(vTripDetails.status, ['scheduled', 'boarding', 'in_progress']),
        gte(vTripDetails.departure_at, new Date(Date.now() - 12 * 3600_000).toISOString()),
      ),
    )
    .orderBy(asc(vTripDetails.departure_at))
    .limit(limit)
}

/**
 * Série mensal de receita/despesa/lucro para os gráficos. Mesma consulta do
 * financeiro (intervalo calculado no fuso de Brasília) — uma implementação só.
 */
export async function getMonthlySeries(months = 6): Promise<MonthlyPoint[]> {
  return getFinanceMonthlySeries(months)
}
