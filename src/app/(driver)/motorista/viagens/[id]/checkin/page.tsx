import { ArrowLeft } from 'lucide-react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { ROUTES } from '@/core/constants'
import { CheckinList } from '@/features/checkin/components/checkin-list'
import { AddPassengerDialog } from '@/features/trips/components/add-passenger-dialog'
import { getTrip, listTripPassengers } from '@/features/trips/queries'
import { formatDateTime } from '@/lib/formatters'

export const metadata = { title: 'Check-in' }

export default async function CheckinPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params

  const trip = await getTrip(id)
  if (!trip) notFound()

  const passengers = await listTripPassengers(id)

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

      <CheckinList
        tripId={trip.id}
        passengers={passengers}
        seatsTotal={trip.seats_total}
      />

      <div className="pt-2">
        <AddPassengerDialog
          tripId={trip.id}
          defaultPrice={0}
          seatsAvailable={trip.seats_available}
          variant="driver"
        />
      </div>
    </div>
  )
}
