import {
  ArrowRight,
  Bus,
  CircleDollarSign,
  Clock,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react'
import Link from 'next/link'
import { ExpenseBreakdownChart } from '@/components/charts/expense-breakdown-chart'
import { MonthlyResultChart } from '@/components/charts/monthly-result-chart'
import { EmptyState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { StatusBadge } from '@/components/shared/status-badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ROUTES } from '@/core/constants'
import { getDashboardStats, getUpcomingTrips } from '@/features/dashboard/queries'
import { getExpenseBreakdown, getMonthlySeries } from '@/features/finance/queries'
import { formatCurrency, formatNumber, formatRelativeDateTime } from '@/lib/formatters'

export const metadata = { title: 'Dashboard' }

export default async function DashboardPage() {
  const [stats, upcoming, monthly, breakdown] = await Promise.all([
    getDashboardStats(),
    getUpcomingTrips(),
    getMonthlySeries(6),
    getExpenseBreakdown(),
  ])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description="Como está a operação hoje."
        action={
          <Button asChild>
            <Link href={ROUTES.trips}>
              Ver viagens
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Viagens hoje"
          value={formatNumber(stats.trips_today)}
          icon={Bus}
          hint={`${stats.drivers_on_road} motorista(s) na estrada`}
        />
        <StatCard
          label="Passageiros hoje"
          value={formatNumber(stats.passengers_today)}
          icon={Users}
          hint={`${formatNumber(stats.passengers_month)} no mês`}
        />
        <StatCard
          label="Faturamento hoje"
          value={formatCurrency(stats.revenue_today)}
          icon={CircleDollarSign}
          accent="success"
        />
        <StatCard
          label="A receber"
          value={formatCurrency(stats.receivable)}
          icon={Clock}
          hint="pagamentos pendentes"
          accent="warning"
        />
        <StatCard
          label="Faturamento do mês"
          value={formatCurrency(stats.revenue_month)}
          icon={TrendingUp}
          accent="success"
        />
        <StatCard
          label="Despesas do mês"
          value={formatCurrency(stats.expense_month)}
          icon={TrendingDown}
          accent="destructive"
        />
        <StatCard
          label="Lucro do mês"
          value={formatCurrency(stats.profit_month)}
          icon={Wallet}
          accent={stats.profit_month >= 0 ? 'success' : 'destructive'}
        />
        <StatCard
          label="Viagens em andamento"
          value={formatNumber(stats.trips_in_progress)}
          icon={Clock}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <MonthlyResultChart data={monthly} />
        <ExpenseBreakdownChart data={breakdown} />
      </div>

      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle className="text-base">Próximas viagens</CardTitle>
          <Button variant="ghost" size="sm" asChild>
            <Link href={ROUTES.trips}>Ver todas</Link>
          </Button>
        </CardHeader>

        <CardContent>
          {upcoming.length === 0 ? (
            <EmptyState
              icon={Bus}
              title="Nenhuma viagem programada"
              description="Crie uma viagem para começar a vender passagens."
              action={
                <Button asChild size="sm">
                  <Link href={ROUTES.trips}>Criar viagem</Link>
                </Button>
              }
            />
          ) : (
            <ul className="divide-y">
              {upcoming.map((trip) => (
                <li key={trip.id}>
                  <Link
                    href={ROUTES.trip(trip.id)}
                    className="flex items-center gap-4 py-3 transition-colors hover:bg-muted/50"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{trip.route_name}</p>
                      <p className="truncate text-sm text-muted-foreground">
                        {formatRelativeDateTime(trip.departure_at)} · {trip.driver_name} ·{' '}
                        {trip.vehicle_plate}
                      </p>
                    </div>

                    <div className="tabular hidden text-right text-sm sm:block">
                      <p className="font-medium">
                        {trip.passengers_count}/{trip.seats_total}
                      </p>
                      <p className="text-muted-foreground">{formatCurrency(trip.revenue)}</p>
                    </div>

                    <StatusBadge kind="trip" status={trip.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
