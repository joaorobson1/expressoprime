import { ArrowLeft } from 'lucide-react'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { OPEN_TRIP_STATUSES, ROUTES } from '@/core/constants'
import { requireDriver } from '@/features/auth/queries'
import { CheckinList } from '@/features/checkin/components/checkin-list'
import { AddPassengerDialog } from '@/features/trips/components/add-passenger-dialog'
import { getDriverTrip, listDriverTripPassengers } from '@/features/trips/queries'
import { formatDateTime } from '@/lib/formatters'

export const metadata = { title: 'Check-in' }

export default async function CheckinPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const user = await requireDriver()

  // Só a viagem do próprio motorista; outra qualquer → 404.
  const trip = await getDriverTrip(id, user.driverId)
  if (!trip) notFound()

  // Check-in só em viagem aberta — encerrada ou cancelada volta para a viagem.
  if (!OPEN_TRIP_STATUSES.includes(trip.status)) redirect(ROUTES.driverTrip(trip.id))

  const passengers = await listDriverTripPassengers(id, user.driverId)

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Button variant="ghost" size="sm" asChild className="-ml-2">
          <Link href={ROUTES.driverTrip(trip.id)}>
            <ArrowLeft className="size-4" aria-hidden />
            Voltar
          </Link>
        </Button>

        <div>
          <h1 className="text-xl font-semibold leading-tight tracking-tight">
            {trip.route_name}
          </h1>
          <p className="tabular text-sm text-muted-foreground">
            {formatDateTime(trip.departure_at)}
          </p>
        </div>
      </div>

      <CheckinList userId={user.id} passengers={passengers} seatsTotal={trip.seats_total} />

      <div className="pt-2">
        <AddPassengerDialog
          tripId={trip.id}
          defaultPrice={trip.route_default_price}
          seatsAvailable={trip.seats_available}
          variant="driver"
        />
      </div>
    </div>
  )
}
