import { FileSearch } from 'lucide-react'
import { EmptyState } from '@/components/shared/empty-state'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatCurrency, formatDate, formatNumber } from '@/lib/formatters'
import { cn } from '@/lib/utils'
import type { CellValue, Report, ReportColumn } from '../types'

function renderCell(value: CellValue | undefined, column: ReportColumn): string {
  if (value === undefined || value === null || value === '') return '—'

  switch (column.format) {
    case 'currency':
      return formatCurrency(Number(value))
    case 'number':
      return formatNumber(Number(value))
    case 'date':
      return formatDate(String(value))
    default:
      return String(value)
  }
}

/** Pré-visualização: as primeiras 50 linhas. O arquivo baixado traz tudo. */
const PREVIEW_LIMIT = 50

export function ReportPreview({ report }: { report: Report }) {
  const rows = report.rows.slice(0, PREVIEW_LIMIT)
  const hidden = report.rows.length - rows.length

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <div className="space-y-1">
          <CardTitle className="text-base">{report.title}</CardTitle>
          <p className="text-sm text-muted-foreground">{report.subtitle}</p>
        </div>
        <p className="tabular shrink-0 text-sm text-muted-foreground">
          {formatNumber(report.rows.length)}{' '}
          {report.rows.length === 1 ? 'linha' : 'linhas'}
        </p>
      </CardHeader>

      <CardContent>
        {report.rows.length === 0 ? (
          <EmptyState
            icon={FileSearch}
            title="Nenhum registro no período"
            description="Ajuste as datas ou os filtros acima."
          />
        ) : (
          <>
            <div className="overflow-hidden rounded-xl border">
              <div className="max-h-[32rem] overflow-auto">
                <Table>
                  <TableHeader className="sticky top-0 bg-muted/60 backdrop-blur-sm">
                    <TableRow className="hover:bg-transparent">
                      {report.columns.map((column) => (
                        <TableHead
                          key={column.key}
                          className={cn(
                            'h-9 whitespace-nowrap',
                            column.align === 'right' && 'text-right',
                          )}
                        >
                          {column.label}
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>

                  <TableBody>
                    {rows.map((row, index) => (
                      <TableRow key={index}>
                        {report.columns.map((column) => (
                          <TableCell
                            key={column.key}
                            className={cn(
                              'whitespace-nowrap py-2',
                              column.align === 'right' && 'tabular text-right',
                            )}
                          >
                            {renderCell(row[column.key], column)}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>

                  {report.totals && (
                    <TableFooter className="sticky bottom-0 bg-muted/80 backdrop-blur-sm">
                      <TableRow className="hover:bg-transparent">
                        {report.columns.map((column) => (
                          <TableCell
                            key={column.key}
                            className={cn(
                              'whitespace-nowrap font-semibold',
                              column.align === 'right' && 'tabular text-right',
                            )}
                          >
                            {report.totals![column.key] === undefined
                              ? ''
                              : renderCell(report.totals![column.key], column)}
                          </TableCell>
                        ))}
                      </TableRow>
                    </TableFooter>
                  )}
                </Table>
              </div>
            </div>

            {hidden > 0 && (
              <p className="mt-3 text-center text-xs text-muted-foreground">
                Mostrando as primeiras {PREVIEW_LIMIT} linhas. O arquivo baixado traz as{' '}
                {formatNumber(report.rows.length)}.
              </p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  )
}
