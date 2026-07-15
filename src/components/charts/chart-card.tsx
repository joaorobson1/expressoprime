'use client'

import { BarChart3, Table as TableIcon } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { cn } from '@/lib/utils'

/**
 * Moldura de todo gráfico do sistema — com a VISÃO DE TABELA embutida.
 *
 * A tabela não é enfeite: é obrigatória. O verde de "receita" fica em 2,82:1 de
 * contraste sobre o card branco (abaixo dos 3:1 exigidos), então a leitura não
 * pode depender só da cor. A tabela é a versão acessível do mesmo dado — e, na
 * prática, é o que o financeiro copia para o Excel.
 */
export function ChartCard({
  title,
  description,
  children,
  table,
  className,
}: {
  title: string
  description?: string
  children: React.ReactNode
  table: { headers: string[]; rows: (string | number)[][] }
  className?: string
}) {
  const [view, setView] = useState<'chart' | 'table'>('chart')

  return (
    <Card className={cn('min-w-0', className)}>
      <CardHeader className="flex-row items-start justify-between space-y-0">
        <div className="space-y-1">
          <CardTitle className="text-base">{title}</CardTitle>
          {description && (
            <p className="text-sm text-muted-foreground">{description}</p>
          )}
        </div>

        <div className="flex shrink-0 rounded-lg border p-0.5">
          <Button
            variant={view === 'chart' ? 'secondary' : 'ghost'}
            size="icon"
            className="size-7"
            onClick={() => setView('chart')}
            aria-label="Ver como gráfico"
            aria-pressed={view === 'chart'}
          >
            <BarChart3 className="size-3.5" aria-hidden />
          </Button>
          <Button
            variant={view === 'table' ? 'secondary' : 'ghost'}
            size="icon"
            className="size-7"
            onClick={() => setView('table')}
            aria-label="Ver como tabela"
            aria-pressed={view === 'table'}
          >
            <TableIcon className="size-3.5" aria-hidden />
          </Button>
        </div>
      </CardHeader>

      <CardContent className="min-w-0">
        {view === 'chart' ? (
          children
        ) : (
          <div className="max-h-72 overflow-auto rounded-lg border">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/60 backdrop-blur-sm">
                <TableRow className="hover:bg-transparent">
                  {table.headers.map((header, index) => (
                    <TableHead
                      key={header}
                      className={cn('h-9', index > 0 && 'text-right')}
                    >
                      {header}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {table.rows.map((row, rowIndex) => (
                  <TableRow key={rowIndex}>
                    {row.map((cell, cellIndex) => (
                      <TableCell
                        key={cellIndex}
                        className={cn(
                          'py-2',
                          cellIndex === 0 ? 'font-medium' : 'tabular text-right',
                        )}
                      >
                        {cell}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
