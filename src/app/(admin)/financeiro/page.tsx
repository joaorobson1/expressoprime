import { Clock, TrendingDown, TrendingUp, Wallet } from 'lucide-react'
import { ExpenseBreakdownChart } from '@/components/charts/expense-breakdown-chart'
import { MonthlyResultChart } from '@/components/charts/monthly-result-chart'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { parseListParams } from '@/core/pagination'
import { FinanceTable } from '@/features/finance/components/finance-table'
import { TransactionFormDialog } from '@/features/finance/components/transaction-form-dialog'
import {
  getExpenseBreakdown,
  getFinanceSummary,
  getMonthlySeries,
  listCategories,
  listRecentTripsForSelect,
  listTransactions,
  TRANSACTION_SORTS,
} from '@/features/finance/queries'
import { formatCurrency } from '@/lib/formatters'

export const metadata = { title: 'Financeiro' }

export default async function FinancePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const params = parseListParams(await searchParams, {
    allowedSorts: [...TRANSACTION_SORTS],
    filterKeys: ['type', 'category', 'from', 'to'],
  })

  const [transactions, summary, monthly, breakdown, categories, trips] = await Promise.all([
    listTransactions(params),
    getFinanceSummary(),
    getMonthlySeries(6),
    getExpenseBreakdown(),
    listCategories(),
    listRecentTripsForSelect(),
  ])

  const options = { categories, trips }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Financeiro"
        description="Toda entrada e saída num lugar só. As passagens entram automaticamente."
        action={<TransactionFormDialog options={options} />}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Faturamento do mês"
          value={formatCurrency(summary.revenue_month)}
          icon={TrendingUp}
          accent="success"
        />
        <StatCard
          label="Despesas do mês"
          value={formatCurrency(summary.expense_month)}
          icon={TrendingDown}
          accent="destructive"
        />
        <StatCard
          label="Lucro do mês"
          value={formatCurrency(summary.profit_month)}
          icon={Wallet}
          accent={summary.profit_month >= 0 ? 'success' : 'destructive'}
        />
        <StatCard
          label="A receber"
          value={formatCurrency(summary.receivable)}
          icon={Clock}
          hint="passagens pendentes"
          accent="warning"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <MonthlyResultChart data={monthly} />
        <ExpenseBreakdownChart data={breakdown} />
      </div>

      <FinanceTable data={transactions} perPage={params.perPage} options={options} />
    </div>
  )
}
