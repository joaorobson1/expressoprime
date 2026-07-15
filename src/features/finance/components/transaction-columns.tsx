'use client'

import type { ColumnDef } from '@tanstack/react-table'
import { Lock, MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { ColumnHeader } from '@/components/data-table/column-header'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { StatusBadge } from '@/components/shared/status-badge'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { formatCurrency, formatDate } from '@/lib/formatters'
import { cn } from '@/lib/utils'
import { deleteTransaction } from '../actions'
import type { TransactionRow } from '../queries'
import { TransactionFormDialog, type TransactionFormOptions } from './transaction-form-dialog'

function RowActions({
  transaction,
  options,
}: {
  transaction: TransactionRow
  options: TransactionFormOptions
}) {
  const [editing, setEditing] = useState(false)

  // Receita de passagem é derivada de `trip_passengers`. Editá-la aqui
  // dessincronizaria o financeiro da lista de embarque.
  if (transaction.is_auto) {
    return (
      <div className="flex justify-end">
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="flex size-9 items-center justify-center text-muted-foreground">
              <Lock className="size-3.5" aria-hidden />
            </span>
          </TooltipTrigger>
          <TooltipContent>
            Gerado pela passagem vendida. Altere pela viagem.
          </TooltipContent>
        </Tooltip>
      </div>
    )
  }

  return (
    <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="Ações">
            <MoreHorizontal className="size-4" aria-hidden />
          </Button>
        </DropdownMenuTrigger>

        <DropdownMenuContent align="end" className="w-44">
          <DropdownMenuItem onSelect={() => setEditing(true)}>
            <Pencil className="size-4" aria-hidden />
            Editar
          </DropdownMenuItem>

          <DropdownMenuSeparator />

          <ConfirmDialog
            title="Excluir lançamento?"
            description={`"${transaction.description}" (${formatCurrency(transaction.amount)}) sai do financeiro.`}
            confirmLabel="Excluir"
            successMessage="Lançamento excluído."
            action={deleteTransaction}
            payload={{ id: transaction.id }}
            trigger={
              <DropdownMenuItem variant="destructive" onSelect={(e) => e.preventDefault()}>
                <Trash2 className="size-4" aria-hidden />
                Excluir
              </DropdownMenuItem>
            }
          />
        </DropdownMenuContent>
      </DropdownMenu>

      <TransactionFormDialog
        transaction={transaction}
        options={options}
        open={editing}
        onOpenChange={setEditing}
      />
    </div>
  )
}

export function buildTransactionColumns(
  options: TransactionFormOptions,
): ColumnDef<TransactionRow, unknown>[] {
  return [
    {
      accessorKey: 'occurred_on',
      header: () => <ColumnHeader column="occurred_on">Data</ColumnHeader>,
      cell: ({ row }) => (
        <span className="tabular whitespace-nowrap text-muted-foreground">
          {formatDate(row.original.occurred_on)}
        </span>
      ),
    },
    {
      accessorKey: 'description',
      header: () => <ColumnHeader column="description">Descrição</ColumnHeader>,
      cell: ({ row }) => (
        <div className="min-w-40">
          <p className="truncate font-medium">{row.original.description}</p>
          {!row.original.is_settled && (
            <p className="text-xs text-amber-600 dark:text-amber-400">
              {row.original.type === 'income' ? 'A receber' : 'A pagar'}
            </p>
          )}
        </div>
      ),
    },
    {
      accessorKey: 'category_id',
      header: () => 'Categoria',
      cell: ({ row }) => (
        <div className="flex items-center gap-2">
          {/* O ponto colorido carrega a identidade; o texto fica em tinta neutra. */}
          <span
            className="size-2 shrink-0 rounded-full"
            style={{ backgroundColor: row.original.category_color }}
            aria-hidden
          />
          <span className="truncate">{row.original.category_name}</span>
        </div>
      ),
    },
    {
      accessorKey: 'type',
      header: () => 'Tipo',
      cell: ({ row }) => <StatusBadge kind="transaction" status={row.original.type} />,
    },
    {
      accessorKey: 'amount',
      header: () => <ColumnHeader column="amount" align="right">Valor</ColumnHeader>,
      cell: ({ row }) => (
        <div className="flex items-center justify-end gap-2">
          {row.original.is_auto && (
            <Badge variant="secondary" className="text-[10px] font-medium">
              automático
            </Badge>
          )}
          <span
            className={cn(
              'tabular whitespace-nowrap font-medium',
              row.original.type === 'income'
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400',
            )}
          >
            {row.original.type === 'income' ? '+' : '−'}
            {formatCurrency(row.original.amount)}
          </span>
        </div>
      ),
    },
    {
      id: 'actions',
      header: () => <span className="sr-only">Ações</span>,
      cell: ({ row }) => <RowActions transaction={row.original} options={options} />,
    },
  ]
}
