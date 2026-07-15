'use client'

import { format, parseISO } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  XAxis,
  YAxis,
} from 'recharts'
import { ChartCard } from '@/components/charts/chart-card'
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart'
import type { MonthlyPoint } from '@/features/finance/queries'
import { formatCompactCurrency, formatCurrency } from '@/lib/formatters'

const config = {
  income: { label: 'Receita', color: 'var(--chart-1)' },
  expense: { label: 'Despesa', color: 'var(--chart-2)' },
  profit: { label: 'Lucro', color: 'var(--chart-3)' },
} satisfies ChartConfig

/**
 * Resultado mensal: colunas de receita e despesa + linha de lucro.
 *
 * As três séries dividem UM ÚNICO eixo — todas estão em reais. Um segundo eixo
 * (o clássico "eixo secundário") inventaria uma correlação que não existe no
 * dado: a relação entre as duas escalas seria arbitrária.
 */
export function MonthlyResultChart({ data }: { data: MonthlyPoint[] }) {
  const rows = data.map((point) => ({
    month: format(parseISO(point.month), 'MMM/yy', { locale: ptBR }),
    income: Number(point.income ?? 0),
    expense: Number(point.expense ?? 0),
    profit: Number(point.profit ?? 0),
  }))

  return (
    <ChartCard
      title="Resultado mensal"
      description="Receita, despesa e lucro dos últimos meses."
      table={{
        headers: ['Mês', 'Receita', 'Despesa', 'Lucro'],
        rows: rows.map((r) => [
          r.month,
          formatCurrency(r.income),
          formatCurrency(r.expense),
          formatCurrency(r.profit),
        ]),
      }}
    >
      <ChartContainer config={config} className="h-64 w-full">
        <ComposedChart data={rows} margin={{ left: 4, right: 4, top: 8 }}>
          {/* Grade só na horizontal, hairline sólida: ela orienta, não compete. */}
          <CartesianGrid vertical={false} strokeDasharray="" className="stroke-border" />

          <XAxis
            dataKey="month"
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            className="text-xs"
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            tickMargin={4}
            width={56}
            tickFormatter={(value: number) => formatCompactCurrency(value)}
            className="tabular text-xs"
          />

          <ChartTooltip
            cursor={{ fill: 'var(--muted)', opacity: 0.4 }}
            content={
              <ChartTooltipContent
                formatter={(value, name) => (
                  <div className="flex w-full items-center justify-between gap-4">
                    <span className="text-muted-foreground">
                      {config[name as keyof typeof config]?.label ?? name}
                    </span>
                    <span className="tabular font-medium">
                      {formatCurrency(Number(value))}
                    </span>
                  </div>
                )}
              />
            }
          />

          {/* barSize ≤ 24 e barGap 2: o vão em cor de superfície é o que separa
              as colunas — não um contorno desenhado em volta delas. */}
          <Bar
            dataKey="income"
            fill="var(--color-income)"
            radius={[4, 4, 0, 0]}
            maxBarSize={24}
          />
          <Bar
            dataKey="expense"
            fill="var(--color-expense)"
            radius={[4, 4, 0, 0]}
            maxBarSize={24}
          />
          <Line
            dataKey="profit"
            type="monotone"
            stroke="var(--color-profit)"
            strokeWidth={2}
            strokeLinecap="round"
            dot={{ r: 4, strokeWidth: 2, className: 'stroke-card' }}
            activeDot={{ r: 5 }}
          />

          <ChartLegend content={<ChartLegendContent />} />
        </ComposedChart>
      </ChartContainer>
    </ChartCard>
  )
}
