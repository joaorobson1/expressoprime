'use client'

import type { ColumnDef } from '@tanstack/react-table'
import { ArrowRight, MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { ColumnHeader } from '@/components/data-table/column-header'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { formatCurrency } from '@/lib/formatters'
import { deleteRoute } from '../actions'
import type { Route } from '../queries'
import { RouteFormDialog } from './route-form-dialog'

function RouteRowActions({ route }: { route: Route }) {
  const [editing, setEditing] = useState(false)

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
            title="Excluir rota?"
            description={`${route.name} sai dos cadastros. As viagens já realizadas nela continuam no histórico.`}
            confirmLabel="Excluir"
            successMessage="Rota excluída."
            action={deleteRoute}
            payload={{ id: route.id }}
            trigger={
              <DropdownMenuItem variant="destructive" onSelect={(e) => e.preventDefault()}>
                <Trash2 className="size-4" aria-hidden />
                Excluir
              </DropdownMenuItem>
            }
          />
        </DropdownMenuContent>
      </DropdownMenu>

      <RouteFormDialog route={route} open={editing} onOpenChange={setEditing} />
    </div>
  )
}

const formatDuration = (minutes: number | null) => {
  if (!minutes) return '—'
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return h > 0 ? `${h}h${m > 0 ? ` ${m}min` : ''}` : `${m}min`
}

export const routeColumns: ColumnDef<Route, unknown>[] = [
  {
    accessorKey: 'origin_city',
    header: () => <ColumnHeader column="origin_city">Rota</ColumnHeader>,
    cell: ({ row }) => (
      <div className="flex min-w-52 items-center gap-2">
        <div>
          <p className="truncate font-medium">{row.original.origin_city}</p>
          <p className="text-xs text-muted-foreground">{row.original.origin_state}</p>
        </div>
        <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <div>
          <p className="truncate font-medium">{row.original.destination_city}</p>
          <p className="text-xs text-muted-foreground">{row.original.destination_state}</p>
        </div>
      </div>
    ),
  },
  {
    accessorKey: 'default_price',
    header: () => <ColumnHeader column="default_price">Preço sugerido</ColumnHeader>,
    cell: ({ row }) => (
      <span className="tabular font-medium">{formatCurrency(row.original.default_price)}</span>
    ),
  },
  {
    id: 'trajeto',
    header: () => 'Trajeto',
    cell: ({ row }) => (
      <span className="tabular text-sm text-muted-foreground">
        {row.original.distance_km ? `${row.original.distance_km} km` : '—'} ·{' '}
        {formatDuration(row.original.duration_minutes)}
      </span>
    ),
  },
  {
    accessorKey: 'is_active',
    header: () => 'Situação',
    cell: ({ row }) =>
      row.original.is_active ? (
        <Badge
          variant="outline"
          className="border-emerald-200 bg-emerald-100 font-medium text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-300"
        >
          Ativa
        </Badge>
      ) : (
        <Badge variant="outline" className="font-medium text-muted-foreground">
          Inativa
        </Badge>
      ),
  },
  {
    id: 'actions',
    header: () => <span className="sr-only">Ações</span>,
    cell: ({ row }) => <RouteRowActions route={row.original} />,
  },
]
