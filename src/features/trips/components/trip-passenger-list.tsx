'use client'

import {
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Users,
  UserX,
} from 'lucide-react'
import { useState } from 'react'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { EmptyState } from '@/components/shared/empty-state'
import { StatusBadge } from '@/components/shared/status-badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useRealtimeRefresh } from '@/hooks/use-realtime-refresh'
import { formatCpf, formatCurrency, formatPhone, whatsappLink } from '@/lib/formatters'
import { cn } from '@/lib/utils'
import { removeTripPassenger } from '../actions'
import type { TripPassenger } from '../queries'
import { EditSaleDialog } from './edit-sale-dialog'

/**
 * Lista de embarque (visão do admin).
 *
 * Assina o Realtime da viagem: quando o motorista marca um embarque no celular,
 * esta tabela atualiza sozinha, sem F5.
 */
export function TripPassengerList({
  tripId,
  passengers,
}: {
  tripId: string
  passengers: TripPassenger[]
}) {
  useRealtimeRefresh({ table: 'trip_passengers', filter: `trip_id=eq.${tripId}` })

  if (passengers.length === 0) {
    return (
      <EmptyState
        icon={Users}
        title="Nenhum passageiro nesta viagem"
        description="Adicione o primeiro passageiro para começar a vender passagens."
      />
    )
  }

  return (
    <div className="overflow-hidden rounded-xl border">
      <div className="overflow-x-auto">
        <Table>
          <TableHeader className="bg-muted/40">
            <TableRow className="hover:bg-transparent">
              <TableHead className="h-10">Passageiro</TableHead>
              <TableHead className="h-10">Contato</TableHead>
              <TableHead className="h-10">Valor</TableHead>
              <TableHead className="h-10">Pagamento</TableHead>
              <TableHead className="h-10">Embarque</TableHead>
              <TableHead className="h-10 w-10" />
            </TableRow>
          </TableHeader>

          <TableBody>
            {passengers.map((p) => (
              <TableRow
                key={p.id}
                // Cancelado fica visível, mas apagado: o motorista precisa saber
                // que a pessoa desistiu, senão fica esperando por ela.
                className={cn(p.boarding_status === 'cancelled' && 'opacity-50')}
              >
                <TableCell className="py-2.5">
                  <p className="font-medium">{p.full_name}</p>
                  <p className="text-xs text-muted-foreground">
                    {p.city}
                    {p.pickup_point && ` · ${p.pickup_point}`}
                  </p>
                </TableCell>

                <TableCell className="py-2.5">
                  <p className="tabular">{formatPhone(p.phone)}</p>
                  {p.cpf && (
                    <p className="tabular text-xs text-muted-foreground">{formatCpf(p.cpf)}</p>
                  )}
                </TableCell>

                <TableCell className="tabular py-2.5 font-medium">
                  {formatCurrency(p.price)}
                </TableCell>

                <TableCell className="py-2.5">
                  <StatusBadge kind="payment" status={p.payment_method} />
                </TableCell>

                <TableCell className="py-2.5">
                  <StatusBadge kind="boarding" status={p.boarding_status} />
                </TableCell>

                <TableCell className="py-2.5">
                  <PassengerRowActions passenger={p} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}

function PassengerRowActions({ passenger }: { passenger: TripPassenger }) {
  const [editing, setEditing] = useState(false)
  const isCancelled = passenger.boarding_status === 'cancelled'

  return (
    <div className="flex justify-end">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="Ações">
            <MoreHorizontal className="size-4" aria-hidden />
          </Button>
        </DropdownMenuTrigger>

        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuItem onSelect={() => setEditing(true)} disabled={isCancelled}>
            <Pencil className="size-4" aria-hidden />
            Editar passagem
          </DropdownMenuItem>

          <DropdownMenuItem asChild>
            <a href={whatsappLink(passenger.phone)} target="_blank" rel="noreferrer">
              <MessageCircle className="size-4" aria-hidden />
              WhatsApp
            </a>
          </DropdownMenuItem>

          {!isCancelled && (
            <>
              <DropdownMenuSeparator />

              <ConfirmDialog
                title="Cancelar passagem?"
                description={`${passenger.full_name} sai da lista de embarque, o assento é liberado e a receita de ${formatCurrency(passenger.price)} é removida do financeiro.`}
                confirmLabel="Cancelar passagem"
                successMessage="Passagem cancelada."
                action={removeTripPassenger}
                payload={{ id: passenger.id }}
                trigger={
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={(e) => e.preventDefault()}
                  >
                    <UserX className="size-4" aria-hidden />
                    Cancelar passagem
                  </DropdownMenuItem>
                }
              />
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <EditSaleDialog passenger={passenger} open={editing} onOpenChange={setEditing} />
    </div>
  )
}
