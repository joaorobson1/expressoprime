'use client'

import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from '@tanstack/react-table'
import { useRouter } from 'next/navigation'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import type { Paginated } from '@/core/pagination'
import { useTableParams } from '@/hooks/use-table-params'
import { cn } from '@/lib/utils'
import { DataTablePagination } from './pagination'

interface DataTableProps<TData extends { id: string }> {
  columns: ColumnDef<TData, unknown>[]
  data: Paginated<TData>
  perPage: number
  /** Busca, filtros e botão de ação. */
  toolbar?: React.ReactNode
  /** Exibido quando não há NENHUM registro (não quando o filtro não achou nada). */
  empty?: React.ReactNode
  /**
   * Torna a linha inteira clicável, navegando para `${rowHrefPrefix}/${row.id}`.
   *
   * É uma STRING, não uma função `(row) => string`: as páginas de listagem são
   * Server Components, e função não atravessa a fronteira servidor → cliente
   * (o React lança "Functions cannot be passed directly to Client Components").
   */
  rowHrefPrefix?: string
}

/**
 * Tabela única do sistema.
 *
 * Paginação, ordenação e busca são TODAS server-side (`manual*: true`): a
 * tabela só renderiza a página que o servidor mandou. Ordenar no cliente
 * ordenaria apenas as 20 linhas visíveis, dando a impressão falsa de ordenar
 * as 3.000 do banco.
 */
export function DataTable<TData extends { id: string }>({
  columns,
  data,
  perPage,
  toolbar,
  empty,
  rowHrefPrefix,
}: DataTableProps<TData>) {
  const router = useRouter()
  const { isPending } = useTableParams()

  const table = useReactTable({
    data: data.rows,
    columns,
    getCoreRowModel: getCoreRowModel(),
    manualPagination: true,
    manualSorting: true,
    manualFiltering: true,
    pageCount: data.pageCount,
  })

  const isEmpty = data.total === 0

  return (
    <div className="space-y-4">
      {toolbar}

      {isEmpty && empty ? (
        empty
      ) : (
        <>
          <div
            className={cn(
              'overflow-hidden rounded-xl border transition-opacity',
              isPending && 'opacity-60',
            )}
          >
            {/* O scroll horizontal fica AQUI dentro: a página nunca rola de lado. */}
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-muted/40">
                  {table.getHeaderGroups().map((headerGroup) => (
                    <TableRow key={headerGroup.id} className="hover:bg-transparent">
                      {headerGroup.headers.map((header) => (
                        <TableHead key={header.id} className="h-10 whitespace-nowrap">
                          {header.isPlaceholder
                            ? null
                            : flexRender(
                                header.column.columnDef.header,
                                header.getContext(),
                              )}
                        </TableHead>
                      ))}
                    </TableRow>
                  ))}
                </TableHeader>

                <TableBody>
                  {table.getRowModel().rows.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={columns.length}
                        className="h-28 text-center text-sm text-muted-foreground"
                      >
                        Nenhum resultado para os filtros aplicados.
                      </TableCell>
                    </TableRow>
                  ) : (
                    table.getRowModel().rows.map((row) => (
                      <TableRow
                        key={row.id}
                        onClick={
                          rowHrefPrefix
                            ? () => router.push(`${rowHrefPrefix}/${row.original.id}`)
                            : undefined
                        }
                        className={cn(rowHrefPrefix && 'cursor-pointer')}
                      >
                        {row.getVisibleCells().map((cell) => (
                          <TableCell key={cell.id} className="py-2.5">
                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>

          <DataTablePagination
            page={data.page}
            pageCount={data.pageCount}
            total={data.total}
            perPage={perPage}
          />
        </>
      )}
    </div>
  )
}
