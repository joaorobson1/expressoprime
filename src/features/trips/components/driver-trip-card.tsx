import { ArrowRight, Bus, Clock, MapPin, Users } from 'lucide-react'
import Link from 'next/link'
import { StatusBadge } from '@/components/shared/status-badge'
import { Card, CardContent } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { ROUTES } from '@/core/constants'
import { formatPlate, formatRelativeDateTime } from '@/lib/formatters'
import { cn } from '@/lib/utils'
import type { Trip } from '../queries'

/**
 * Cartão de viagem do motorista.
 *
 * `highlight` é a "próxima viagem" — a informação que ele abre o app para ver.
 * Ela ganha destaque visual e mostra o progresso do embarque.
 */
export function DriverTripCard({
  trip,
  highlight = false,
}: {
  trip: Trip
  highlight?: boolean
}) {
  const progress =
    trip.passengers_count > 0 ? (trip.boarded_count / trip.passengers_count) * 100 : 0

  return (
    <Link href={ROUTES.driverTrip(trip.id)} className="block">
      <Card
        className={cn(
          'gap-0 py-0 transition-colors hover:border-primary/50',
          highlight && 'border-primary/40 bg-primary/[0.03] shadow-sm',
        )}
      >
        <CardContent className="space-y-3 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-1.5 text-sm font-medium text-primary">
                <Clock className="size-3.5" aria-hidden />
                {formatRelativeDateTime(trip.departure_at)}
              </div>
              <p className="truncate text-lg font-semibold leading-tight">
                {trip.route_name}
              </p>
            </div>

            <StatusBadge kind="trip" status={trip.status} />
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <Users className="size-3.5" aria-hidden />
              <span className="tabular">
                {trip.passengers_count} {trip.passengers_count === 1 ? 'passageiro' : 'passageiros'}
              </span>
            </span>
            <span className="flex items-center gap-1.5">
              <Bus className="size-3.5" aria-hidden />
              <span className="tabular">{formatPlate(trip.vehicle_plate)}</span>
            </span>
            <span className="flex items-center gap-1.5">
              <MapPin className="size-3.5" aria-hidden />
              {trip.origin_city} → {trip.destination_city}
            </span>
          </div>

          {(trip.status === 'boarding' || trip.status === 'in_progress') &&
            trip.passengers_count > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Embarque</span>
                  <span className="tabular font-medium">
                    {trip.boarded_count}/{trip.passengers_count}
                  </span>
                </div>
                <Progress value={progress} className="h-1.5" />
              </div>
            )}

          {highlight && (
            <div className="flex items-center gap-1 pt-1 text-sm font-medium text-primary">
              Abrir viagem
              <ArrowRight className="size-4" aria-hidden />
            </div>
          )}
        </CardContent>
      </Card>
    </Link>
  )
}
