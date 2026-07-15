'use client'

import type { ColumnDef } from '@tanstack/react-table'
import { ColumnHeader } from '@/components/data-table/column-header'
import { StatusBadge } from '@/components/shared/status-badge'
import { Progress } from '@/components/ui/progress'
import { formatCurrency, formatPlate, formatRelativeDateTime } from '@/lib/formatters'
import type { Trip } from '../queries'

export const tripColumns: ColumnDef<Trip, unknown>[] = [
  {
    accessorKey: 'route_name',
    header: () => <ColumnHeader column="route_name">Viagem</ColumnHeader>,
    cell: ({ row }) => (
      <div className="min-w-44">
        <p className="truncate font-medium">{row.original.route_name}</p>
        <p className="tabular truncate text-xs text-muted-foreground">{row.original.code}</p>
      </div>
    ),
  },
  {
    accessorKey: 'departure_at',
    header: () => <ColumnHeader column="departure_at">Partida</ColumnHeader>,
    cell: ({ row }) => (
      <span className="tabular whitespace-nowrap">
        {formatRelativeDateTime(row.original.departure_at)}
      </span>
    ),
  },
  {
    id: 'operacao',
    header: () => 'Motorista / Veículo',
    cell: ({ row }) => (
      <div className="min-w-32">
        <p className="truncate">{row.original.driver_name}</p>
        <p className="tabular truncate text-xs text-muted-foreground">
          {formatPlate(row.original.vehicle_plate)}
        </p>
      </div>
    ),
  },
  {
    accessorKey: 'passengers_count',
    header: () => <ColumnHeader column="passengers_count">Ocupação</ColumnHeader>,
    cell: ({ row }) => {
      const { passengers_count, seats_total, boarded_count, status } = row.original
      const pct = seats_total > 0 ? (passengers_count / seats_total) * 100 : 0
      const boarding = status === 'boarding' || status === 'in_progress'

      return (
        <div className="w-28 space-y-1">
          <p className="tabular text-sm font-medium">
            {passengers_count}/{seats_total}
            {boarding && (
              <span className="ml-1 text-xs font-normal text-muted-foreground">
                · {boarded_count} a bordo
              </span>
            )}
          </p>
          <Progress value={pct} className="h-1.5" />
        </div>
      )
    },
  },
  {
    accessorKey: 'revenue',
    header: () => 'Receita',
    cell: ({ row }) => (
      <div className="tabular">
        <p className="font-medium">{formatCurrency(row.original.revenue)}</p>
        {row.original.pending_amount > 0 && (
          <p className="text-xs text-amber-600 dark:text-amber-400">
            {formatCurrency(row.original.pending_amount)} a receber
          </p>
        )}
      </div>
    ),
  },
  {
    accessorKey: 'status',
    header: () => <ColumnHeader column="status">Status</ColumnHeader>,
    cell: ({ row }) => <StatusBadge kind="trip" status={row.original.status} />,
  },
]
