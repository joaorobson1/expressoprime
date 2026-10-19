import { ArrowLeft, Bus, ClipboardCheck, MapPin, Phone, Users } from 'lucide-react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { StatusBadge } from '@/components/shared/status-badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { OPEN_TRIP_STATUSES, ROUTES } from '@/core/constants'
import { AddPassengerDialog } from '@/features/trips/components/add-passenger-dialog'
import { TripStatusSelect } from '@/features/trips/components/trip-status-select'
import { requireDriver } from '@/features/auth/queries'
import { getDriverTrip, listDriverTripPassengers } from '@/features/trips/queries'
import {
  formatCurrency,
  formatDateTime,
  formatPhone,
  formatPlate,
  whatsappLink,
} from '@/lib/formatters'

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { driverId } = await requireDriver()
  const trip = await getDriverTrip((await params).id, driverId)
  return { title: trip ? trip.route_name : 'Viagem' }
}

export default async function DriverTripPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const { driverId } = await requireDriver()

  // Viagem de outro motorista "não existe" para ele — o `notFound()` cobre
  // os dois casos com a mesma resposta (não revela que o id é válido).
  const trip = await getDriverTrip(id, driverId)
  if (!trip) notFound()

  const passengers = await listDriverTripPassengers(id, driverId)
  const active = passengers.filter((p) => p.boarding_status !== 'cancelled')
  const isOpen = OPEN_TRIP_STATUSES.includes(trip.status)

  return (
    <div className="space-y-5">
      <Button variant="ghost" size="sm" asChild className="-ml-2">
        <Link href={ROUTES.driverTrips}>
          <ArrowLeft className="size-4" aria-hidden />
          Minhas viagens
        </Link>
      </Button>

      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-xl font-semibold leading-tight tracking-tight">
              {trip.route_name}
            </h1>
            <p className="tabular text-sm text-muted-foreground">
              {formatDateTime(trip.departure_at)} · {trip.code}
            </p>
          </div>
          <StatusBadge kind="trip" status={trip.status} />
        </div>

        <TripStatusSelect tripId={trip.id} status={trip.status} mode="driver" className="w-full" />
      </div>

      <Card className="gap-0 py-0">
        <CardContent className="space-y-3 p-4 text-sm">
          <div className="flex items-center gap-2">
            <Bus className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <span className="tabular font-medium">{formatPlate(trip.vehicle_plate)}</span>
            <span className="text-muted-foreground">
              {trip.vehicle_brand} {trip.vehicle_model}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <MapPin className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <span>
              {trip.origin_city}/{trip.origin_state} → {trip.destination_city}/
              {trip.destination_state}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Users className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <span className="tabular">
              {active.length} de {trip.seats_total} lugares · {trip.boarded_count} embarcados
            </span>
          </div>

          {trip.notes && (
            <>
              <Separator />
              <p className="whitespace-pre-wrap text-muted-foreground">{trip.notes}</p>
            </>
          )}
        </CardContent>
      </Card>

      {isOpen && (
        <div className="grid gap-2">
          <Button size="lg" className="h-12" asChild>
            <Link href={ROUTES.driverCheckin(trip.id)}>
              <ClipboardCheck className="size-5" aria-hidden />
              Fazer check-in
            </Link>
          </Button>

          <AddPassengerDialog
            tripId={trip.id}
            defaultPrice={trip.route_default_price}
            seatsAvailable={trip.seats_available}
            variant="driver"
          />
        </div>
      )}

      <section className="space-y-3">
        <h2 className="text-sm font-medium text-muted-foreground">
          Passageiros ({active.length})
        </h2>

        <ul className="space-y-2">
          {active.map((p) => (
            <li key={p.id}>
              <Card className="gap-0 py-0">
                <CardContent className="flex items-center gap-3 p-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{p.full_name}</p>
                    <p className="tabular truncate text-sm text-muted-foreground">
                      {p.city} · {formatPhone(p.phone)}
                    </p>
                    {p.pickup_point && (
                      <p className="truncate text-xs text-muted-foreground">
                        Embarque: {p.pickup_point}
                      </p>
                    )}
                  </div>

                  <div className="shrink-0 space-y-1 text-right">
                    <p className="tabular text-sm font-medium">{formatCurrency(p.price)}</p>
                    <StatusBadge kind="boarding" status={p.boarding_status} />
                  </div>

                  <Button variant="ghost" size="icon" asChild aria-label={`Ligar para ${p.full_name}`}>
                    <a href={whatsappLink(p.phone)} target="_blank" rel="noreferrer">
                      <Phone className="size-4" aria-hidden />
                    </a>
                  </Button>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
