import { Bus } from 'lucide-react'
import Link from 'next/link'
import { EmptyState } from '@/components/shared/empty-state'
import { Button } from '@/components/ui/button'
import { ROUTES } from '@/core/constants'
import { requireDriver } from '@/features/auth/queries'
import { QrScanner } from '@/features/checkin/components/qr-scanner'
import { DriverTripCard } from '@/features/trips/components/driver-trip-card'
import { getNextDriverTrip, listUpcomingDriverTrips } from '@/features/trips/queries'

export const metadata = { title: 'Início' }

export default async function DriverHomePage() {
  const { profile, driverId } = await requireDriver()

  const nextTrip = await getNextDriverTrip(driverId)
  // "Depois dessa": as seguintes, da mais próxima para a mais distante,
  // excluindo a que já está em destaque no topo.
  const upcoming = nextTrip
    ? await listUpcomingDriverTrips(driverId, { excludeId: nextTrip.id, limit: 3 })
    : []

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-muted-foreground">Olá,</p>
        <h1 className="text-xl font-semibold tracking-tight">
          {profile.full_name.split(' ')[0]}
        </h1>
      </div>

      <section className="space-y-3">
        <h2 className="text-sm font-medium text-muted-foreground">Próxima viagem</h2>

        {nextTrip ? (
          <DriverTripCard trip={nextTrip} highlight />
        ) : (
          <EmptyState
            icon={Bus}
            title="Nenhuma viagem programada"
            description="Quando a administração atribuir uma viagem a você, ela aparece aqui."
          />
        )}

        <QrScanner />
      </section>

      {upcoming.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium text-muted-foreground">Depois dessa</h2>
            <Button variant="ghost" size="sm" asChild>
              <Link href={ROUTES.driverTrips}>Ver todas</Link>
            </Button>
          </div>

          <div className="space-y-3">
            {upcoming.map((trip) => (
              <DriverTripCard key={trip.id} trip={trip} />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
