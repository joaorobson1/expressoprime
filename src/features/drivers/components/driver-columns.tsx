'use client'

import type { ColumnDef } from '@tanstack/react-table'
import { AlertTriangle, KeyRound, MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { ColumnHeader } from '@/components/data-table/column-header'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { formatCpf, formatDate, formatPhone, initials } from '@/lib/formatters'
import { deleteDriver } from '../actions'
import type { Driver } from '../queries'
import { DriverFormDialog } from './driver-form-dialog'
import { ResetPasswordDialog } from './reset-password-dialog'

function DriverRowActions({ driver }: { driver: Driver }) {
  const [editing, setEditing] = useState(false)
  const [resetting, setResetting] = useState(false)

  return (
    <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="Ações">
            <MoreHorizontal className="size-4" aria-hidden />
          </Button>
        </DropdownMenuTrigger>

        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuItem onSelect={() => setEditing(true)}>
            <Pencil className="size-4" aria-hidden />
            Editar
          </DropdownMenuItem>

          <DropdownMenuItem onSelect={() => setResetting(true)}>
            <KeyRound className="size-4" aria-hidden />
            Redefinir senha
          </DropdownMenuItem>

          <DropdownMenuSeparator />

          <ConfirmDialog
            title="Excluir motorista?"
            description={`${driver.full_name} perde o acesso ao aplicativo imediatamente. As viagens já realizadas continuam no histórico.`}
            confirmLabel="Excluir"
            successMessage="Motorista excluído e acesso revogado."
            action={deleteDriver}
            payload={{ id: driver.id }}
            trigger={
              <DropdownMenuItem variant="destructive" onSelect={(e) => e.preventDefault()}>
                <Trash2 className="size-4" aria-hidden />
                Excluir
              </DropdownMenuItem>
            }
          />
        </DropdownMenuContent>
      </DropdownMenu>

      <DriverFormDialog driver={driver} open={editing} onOpenChange={setEditing} />
      <ResetPasswordDialog driver={driver} open={resetting} onOpenChange={setResetting} />
    </div>
  )
}

export const driverColumns: ColumnDef<Driver, unknown>[] = [
  {
    accessorKey: 'full_name',
    header: () => <ColumnHeader column="full_name">Motorista</ColumnHeader>,
    cell: ({ row }) => (
      <div className="flex min-w-48 items-center gap-3">
        <Avatar className="size-8">
          <AvatarImage src={row.original.avatar_url ?? undefined} alt="" />
          <AvatarFallback className="text-xs">
            {initials(row.original.full_name)}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <p className="truncate font-medium">{row.original.full_name}</p>
          <p className="truncate text-xs text-muted-foreground">{row.original.email}</p>
        </div>
      </div>
    ),
  },
  {
    accessorKey: 'phone',
    header: () => 'Contato',
    cell: ({ row }) => (
      <div className="tabular">
        <p>{formatPhone(row.original.phone)}</p>
        <p className="text-xs text-muted-foreground">{formatCpf(row.original.cpf)}</p>
      </div>
    ),
  },
  {
    accessorKey: 'cnh_expires_at',
    header: () => <ColumnHeader column="cnh_expires_at">CNH</ColumnHeader>,
    cell: ({ row }) => {
      const { cnh_category, cnh_expires_at, cnh_expired, cnh_expiring_soon } = row.original

      if (!cnh_expires_at) {
        return <span className="text-sm text-muted-foreground">—</span>
      }

      return (
        <div className="flex items-center gap-1.5">
          {cnh_category && (
            <Badge variant="secondary" className="font-medium">
              {cnh_category}
            </Badge>
          )}
          <span
            className={
              cnh_expired
                ? 'tabular flex items-center gap-1 text-sm font-medium text-rose-600 dark:text-rose-400'
                : cnh_expiring_soon
                  ? 'tabular flex items-center gap-1 text-sm font-medium text-amber-600 dark:text-amber-400'
                  : 'tabular text-sm text-muted-foreground'
            }
          >
            {(cnh_expired || cnh_expiring_soon) && (
              <AlertTriangle className="size-3.5" aria-hidden />
            )}
            {formatDate(cnh_expires_at)}
          </span>
        </div>
      )
    },
  },
  {
    accessorKey: 'trips_count',
    header: () => 'Viagens',
    cell: ({ row }) => <span className="tabular">{row.original.trips_count}</span>,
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
    cell: ({ row }) => <DriverRowActions driver={row.original} />,
  },
]
