import { Bus } from 'lucide-react'
import { EmptyState } from '@/components/shared/empty-state'
import { DriverTripCard } from '@/features/trips/components/driver-trip-card'
import { listDriverTrips } from '@/features/trips/queries'

export const metadata = { title: 'Minhas viagens' }

export default async function DriverTripsPage() {
  // A RLS já restringe às viagens deste motorista — a query não precisa filtrar.
  const trips = await listDriverTrips()

  const open = trips.filter((t) =>
    ['scheduled', 'boarding', 'in_progress'].includes(t.status),
  )
  const done = trips.filter((t) => ['completed', 'cancelled'].includes(t.status))

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold tracking-tight">Minhas viagens</h1>

      {trips.length === 0 ? (
        <EmptyState
          icon={Bus}
          title="Nenhuma viagem"
          description="Você ainda não tem viagens atribuídas."
        />
      ) : (
        <>
          {open.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-medium text-muted-foreground">Em aberto</h2>
              <div className="space-y-3">
                {open.map((trip) => (
                  <DriverTripCard key={trip.id} trip={trip} />
                ))}
              </div>
            </section>
          )}

          {done.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-medium text-muted-foreground">Histórico</h2>
              <div className="space-y-3">
                {done.map((trip) => (
                  <DriverTripCard key={trip.id} trip={trip} />
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  )
}
