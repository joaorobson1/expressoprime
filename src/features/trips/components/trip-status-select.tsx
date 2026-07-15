'use client'

import { useTransition } from 'react'
import { toast } from 'sonner'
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

/**
 * Troca o status da viagem em um clique.
 *
 * Usado pelo admin E pelo motorista — a RLS é quem decide se a escrita passa
 * (o motorista só altera a viagem dele).
 */
export function TripStatusSelect({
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
      const result = await updateTripStatus({ id: tripId, status: next as TripStatus })

      if (result.ok) {
        toast.success(`Viagem marcada como "${TRIP_STATUS[next as TripStatus].label}".`)
      } else {
        toast.error(result.error)
      }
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
