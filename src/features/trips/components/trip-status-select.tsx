'use client'

import { Loader2 } from 'lucide-react'
import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { TRIP_STATUS, TRIP_STATUS_OPTIONS } from '@/core/constants'
import { cn } from '@/lib/utils'
import type { TripStatus } from '@/types/database.types'
import { updateTripStatus } from '../actions'
import { DRIVER_NEXT_ACTION } from '../status-machine'

/** Chama a action sem deixar uma falha de rede derrubar a tela. */
async function changeStatus(tripId: string, status: TripStatus): Promise<boolean> {
  try {
    const result = await updateTripStatus({ id: tripId, status })
    if (result.ok) {
      toast.success(`Viagem marcada como "${TRIP_STATUS[status].label}".`)
      return true
    }
    toast.error(result.error)
  } catch {
    toast.error('Sem conexão. Tente de novo quando o sinal voltar.')
  }
  return false
}

/**
 * Status da viagem.
 *
 *  - `admin`: Select com todos os status (cancelar, reabrir…).
 *  - `driver`: só o próximo passo do ciclo (Iniciar embarque → Partir →
 *    Finalizar viagem), com confirmação. O servidor impõe a mesma regra.
 */
export function TripStatusSelect({
  tripId,
  status,
  mode = 'admin',
  className,
}: {
  tripId: string
  status: TripStatus
  mode?: 'admin' | 'driver'
  className?: string
}) {
  if (mode === 'driver') {
    return <DriverNextStep tripId={tripId} status={status} className={className} />
  }
  return <AdminStatusSelect tripId={tripId} status={status} className={className} />
}

function AdminStatusSelect({
  tripId,
  status,
  className,
}: {
  tripId: string
  status: TripStatus
  className?: string
}) {
  const [isPending, startTransition] = useTransition()

  function onChange(next: string) {
    startTransition(async () => {
      await changeStatus(tripId, next as TripStatus)
    })
  }

  return (
    <Select value={status} onValueChange={onChange} disabled={isPending}>
      <SelectTrigger
        className={cn('w-40 font-medium', TRIP_STATUS[status].className, className)}
        aria-label="Status da viagem"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {TRIP_STATUS_OPTIONS.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function DriverNextStep({
  tripId,
  status,
  className,
}: {
  tripId: string
  status: TripStatus
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const [isPending, startTransition] = useTransition()
  const next = DRIVER_NEXT_ACTION[status]

  // Viagem encerrada ou cancelada: nada a fazer pelo motorista.
  if (!next) return null

  function onConfirm(event: React.MouseEvent) {
    event.preventDefault()
    if (!next) return
    startTransition(async () => {
      if (await changeStatus(tripId, next.to)) setOpen(false)
    })
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button size="lg" className={cn('h-12', className)} disabled={isPending}>
          {isPending && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {next.label}
        </Button>
      </AlertDialogTrigger>

      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{next.label}?</AlertDialogTitle>
          <AlertDialogDescription>{next.confirm}</AlertDialogDescription>
        </AlertDialogHeader>

        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Voltar</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm} disabled={isPending}>
            {isPending && <Loader2 className="size-4 animate-spin" aria-hidden />}
            {next.label}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
