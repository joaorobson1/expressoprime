import type { LucideIcon } from 'lucide-react'
import { TrendingDown, TrendingUp } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { cn } from '@/lib/utils'

export interface StatCardProps {
  label: string
  value: string
  icon: LucideIcon
  hint?: string
  /** Variação percentual vs. o período anterior. Positivo nem sempre é bom — ver `invertTrend`. */
  trend?: number
  /** Para despesas: subir é ruim. Inverte a cor, não o sinal. */
  invertTrend?: boolean
  accent?: 'default' | 'success' | 'destructive' | 'warning'
}

const ACCENTS = {
  default: 'bg-primary/10 text-primary',
  success: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  destructive: 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
  warning: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
} as const

export function StatCard({
  label,
  value,
  icon: Icon,
  hint,
  trend,
  invertTrend = false,
  accent = 'default',
}: StatCardProps) {
  const hasTrend = trend !== undefined && Number.isFinite(trend)
  const isUp = hasTrend && trend > 0
  const isGood = invertTrend ? !isUp : isUp

  return (
    <Card className="gap-0 py-4">
      <CardContent className="px-4">
        <div className="flex items-start justify-between gap-3">
          <p className="text-sm font-medium text-muted-foreground">{label}</p>
          <div
            className={cn(
              'flex size-8 shrink-0 items-center justify-center rounded-lg',
              ACCENTS[accent],
            )}
          >
            <Icon className="size-4" aria-hidden />
          </div>
        </div>

        <p className="tabular mt-2 text-2xl font-semibold tracking-tight">{value}</p>

        <div className="mt-1.5 flex items-center gap-1.5 text-xs">
          {hasTrend && trend !== 0 && (
            <span
              className={cn(
                'inline-flex items-center gap-0.5 font-medium',
                isGood
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400',
              )}
            >
              {isUp ? (
                <TrendingUp className="size-3.5" aria-hidden />
              ) : (
                <TrendingDown className="size-3.5" aria-hidden />
              )}
              {Math.abs(trend).toFixed(0)}%
            </span>
          )}
          {hint && <span className="text-muted-foreground">{hint}</span>}
        </div>
      </CardContent>
    </Card>
  )
}
