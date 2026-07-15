'use client'

import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTableParams } from '@/hooks/use-table-params'
import { formatNumber } from '@/lib/formatters'

export function DataTablePagination({
  page,
  pageCount,
  total,
  perPage,
}: {
  page: number
  pageCount: number
  total: number
  perPage: number
}) {
  const { setParams, isPending } = useTableParams()

  const from = total === 0 ? 0 : (page - 1) * perPage + 1
  const to = Math.min(page * perPage, total)

  const go = (next: number) => setParams({ page: next })

  return (
    <div className="flex flex-col-reverse items-center justify-between gap-3 px-1 sm:flex-row">
      <p className="tabular text-sm text-muted-foreground">
        {total === 0
          ? 'Nenhum registro'
          : `${formatNumber(from)}–${formatNumber(to)} de ${formatNumber(total)}`}
      </p>

      <div className="flex items-center gap-1">
        <Button
          variant="outline"
          size="icon"
          onClick={() => go(1)}
          disabled={page <= 1 || isPending}
          aria-label="Primeira página"
        >
          <ChevronsLeft className="size-4" aria-hidden />
        </Button>
        <Button
          variant="outline"
          size="icon"
          onClick={() => go(page - 1)}
          disabled={page <= 1 || isPending}
          aria-label="Página anterior"
        >
          <ChevronLeft className="size-4" aria-hidden />
        </Button>

        <span className="tabular px-3 text-sm font-medium">
          {page} / {pageCount}
        </span>

        <Button
          variant="outline"
          size="icon"
          onClick={() => go(page + 1)}
          disabled={page >= pageCount || isPending}
          aria-label="Próxima página"
        >
          <ChevronRight className="size-4" aria-hidden />
        </Button>
        <Button
          variant="outline"
          size="icon"
          onClick={() => go(pageCount)}
          disabled={page >= pageCount || isPending}
          aria-label="Última página"
        >
          <ChevronsRight className="size-4" aria-hidden />
        </Button>
      </div>
    </div>
  )
}
