'use client'

import type { ColumnDef } from '@tanstack/react-table'
import { ColumnHeader } from '@/components/data-table/column-header'
import { formatCpf, formatDate, formatPhone } from '@/lib/formatters'
import type { Passenger } from '../queries'
import { PassengerRowActions } from './passenger-row-actions'

export const passengerColumns: ColumnDef<Passenger, unknown>[] = [
  {
    accessorKey: 'full_name',
    header: () => <ColumnHeader column="full_name">Nome</ColumnHeader>,
    cell: ({ row }) => (
      <div className="min-w-40">
        <p className="truncate font-medium">{row.original.full_name}</p>
        {row.original.cpf && (
          <p className="tabular truncate text-xs text-muted-foreground">
            {formatCpf(row.original.cpf)}
          </p>
        )}
      </div>
    ),
  },
  {
    accessorKey: 'phone',
    header: () => 'Telefone',
    cell: ({ row }) => <span className="tabular">{formatPhone(row.original.phone)}</span>,
  },
  {
    accessorKey: 'city',
    header: () => <ColumnHeader column="city">Cidade</ColumnHeader>,
    cell: ({ row }) => <span className="truncate">{row.original.city}</span>,
  },
  {
    accessorKey: 'created_at',
    header: () => <ColumnHeader column="created_at">Cadastrado em</ColumnHeader>,
    cell: ({ row }) => (
      <span className="tabular text-muted-foreground">
        {formatDate(row.original.created_at)}
      </span>
    ),
  },
  {
    id: 'actions',
    header: () => <span className="sr-only">Ações</span>,
    cell: ({ row }) => <PassengerRowActions passenger={row.original} />,
  },
]
