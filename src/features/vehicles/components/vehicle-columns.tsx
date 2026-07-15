'use client'

import type { ColumnDef } from '@tanstack/react-table'
import { MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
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
import { formatPlate } from '@/lib/formatters'
import { deleteVehicle } from '../actions'
import type { Vehicle } from '../queries'
import { VehicleFormDialog } from './vehicle-form-dialog'

function VehicleRowActions({ vehicle }: { vehicle: Vehicle }) {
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
            title="Excluir veículo?"
            description={`${formatPlate(vehicle.plate)} sai dos cadastros. As viagens já realizadas com ele continuam no histórico.`}
            confirmLabel="Excluir"
            successMessage="Veículo excluído."
            action={deleteVehicle}
            payload={{ id: vehicle.id }}
            trigger={
              <DropdownMenuItem variant="destructive" onSelect={(e) => e.preventDefault()}>
                <Trash2 className="size-4" aria-hidden />
                Excluir
              </DropdownMenuItem>
            }
          />
        </DropdownMenuContent>
      </DropdownMenu>

      <VehicleFormDialog vehicle={vehicle} open={editing} onOpenChange={setEditing} />
    </div>
  )
}

export const vehicleColumns: ColumnDef<Vehicle, unknown>[] = [
  {
    accessorKey: 'plate',
    header: () => <ColumnHeader column="plate">Placa</ColumnHeader>,
    cell: ({ row }) => (
      <span className="tabular font-medium">{formatPlate(row.original.plate)}</span>
    ),
  },
  {
    accessorKey: 'model',
    header: () => <ColumnHeader column="model">Veículo</ColumnHeader>,
    cell: ({ row }) => (
      <div className="min-w-36">
        <p className="truncate font-medium">
          {row.original.brand} {row.original.model}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {[row.original.year, row.original.color].filter(Boolean).join(' · ') || '—'}
        </p>
      </div>
    ),
  },
  {
    accessorKey: 'capacity',
    header: () => <ColumnHeader column="capacity">Lotação</ColumnHeader>,
    cell: ({ row }) => (
      <span className="tabular">{row.original.capacity} lugares</span>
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
          Ativo
        </Badge>
      ) : (
        <Badge variant="outline" className="font-medium text-muted-foreground">
          Inativo
        </Badge>
      ),
  },
  {
    id: 'actions',
    header: () => <span className="sr-only">Ações</span>,
    cell: ({ row }) => <VehicleRowActions vehicle={row.original} />,
  },
]
