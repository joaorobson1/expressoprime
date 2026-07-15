'use client'

import { Bar, BarChart, CartesianGrid, LabelList, XAxis, YAxis } from 'recharts'
import { ChartCard } from '@/components/charts/chart-card'
import { EmptyState } from '@/components/shared/empty-state'
import { TrendingDown } from 'lucide-react'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart'
import type { CategoryPoint } from '@/features/finance/queries'
import { formatCompactCurrency, formatCurrency, formatPercent } from '@/lib/formatters'

const config = {
  total: { label: 'Despesa', color: 'var(--chart-3)' },
} satisfies ChartConfig

/**
 * Composição das despesas do mês — barras horizontais ordenadas.
 *
 * NÃO é uma rosca. São até 9 categorias (combustível, pedágio, alimentação…) e
 * uma rosca só funciona para parte-do-todo "de relance", com no máximo 6 fatias:
 * acima disso, fatias de tamanho parecido ficam indistinguíveis. Barras
 * ordenadas respondem na hora a pergunta que o dono da empresa realmente faz —
 * "no que eu mais gastei?".
 *
 * Uma cor só para todas as barras: a categoria não tem ordem natural, então
 * pintar cada uma de um tom diferente gastaria o único canal livre repetindo
 * uma informação que o comprimento da barra já dá.
 */
export function ExpenseBreakdownChart({ data }: { data: CategoryPoint[] }) {
  const total = data.reduce((sum, point) => sum + Number(point.total), 0)

  const rows = data
    .map((point) => ({
      category: point.category_name,
      total: Number(point.total),
      share: total > 0 ? (Number(point.total) / total) * 100 : 0,
    }))
    .sort((a, b) => b.total - a.total)

  if (rows.length === 0) {
    return (
      <ChartCard
        title="Onde o dinheiro saiu"
        description="Despesas do mês por categoria."
        table={{ headers: ['Categoria', 'Valor', '% do total'], rows: [] }}
      >
        <EmptyState
          icon={TrendingDown}
          title="Nenhuma despesa no mês"
          description="Os lançamentos de saída aparecem aqui, ordenados do maior para o menor."
          className="border-0"
        />
      </ChartCard>
    )
  }

  return (
    <ChartCard
      title="Onde o dinheiro saiu"
      description={`${formatCurrency(total)} em despesas neste mês.`}
      table={{
        headers: ['Categoria', 'Valor', '% do total'],
        rows: rows.map((r) => [r.category, formatCurrency(r.total), formatPercent(r.share)]),
      }}
    >
      <ChartContainer
        config={config}
        className="w-full"
        // A altura acompanha o número de categorias: fixá-la esconderia
        // o eixo e criaria um scroll minúsculo dentro do card.
        style={{ height: Math.max(180, rows.length * 40 + 40) }}
      >
        <BarChart
          data={rows}
          layout="vertical"
          margin={{ left: 4, right: 56, top: 4, bottom: 4 }}
        >
          <CartesianGrid horizontal={false} strokeDasharray="" className="stroke-border" />

          <XAxis
            type="number"
            tickLine={false}
            axisLine={false}
            tickFormatter={(value: number) => formatCompactCurrency(value)}
            className="tabular text-xs"
          />
          <YAxis
            type="category"
            dataKey="category"
            tickLine={false}
            axisLine={false}
            width={92}
            className="text-xs"
          />

          <ChartTooltip
            cursor={{ fill: 'var(--muted)', opacity: 0.4 }}
            content={
              <ChartTooltipContent
                formatter={(value, _name, item) => (
                  <div className="flex w-full items-center justify-between gap-4">
                    <span className="text-muted-foreground">
                      {formatPercent((item?.payload as { share: number })?.share ?? 0)} do total
                    </span>
                    <span className="tabular font-medium">
                      {formatCurrency(Number(value))}
                    </span>
                  </div>
                )}
              />
            }
          />

          <Bar dataKey="total" fill="var(--color-total)" radius={[0, 4, 4, 0]} maxBarSize={24}>
            {/* Valor na ponta da barra: uma série só não precisa de legenda,
                e o rótulo direto poupa a viagem até o eixo. */}
            <LabelList
              dataKey="total"
              position="right"
              offset={8}
              className="tabular fill-muted-foreground text-xs"
              formatter={(value) => formatCompactCurrency(Number(value ?? 0))}
            />
          </Bar>
        </BarChart>
      </ChartContainer>
    </ChartCard>
  )
}
