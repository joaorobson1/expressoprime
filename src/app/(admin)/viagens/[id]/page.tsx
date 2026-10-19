import {
  ArrowLeft,
  Bus,
  CircleDollarSign,
  Clock,
  MapPin,
  Trash2,
  User,
  Users,
} from 'lucide-react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { StatCard } from '@/components/shared/stat-card'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { OPEN_TRIP_STATUSES, ROUTES } from '@/core/constants'
import { requireAdmin } from '@/features/auth/queries'
import { listActiveDrivers } from '@/features/drivers/queries'
import { listActiveRoutes } from '@/features/routes/queries'
import { deleteTrip } from '@/features/trips/actions'
import { AddPassengerDialog } from '@/features/trips/components/add-passenger-dialog'
import { PassengerManifest } from '@/features/trips/components/passenger-manifest'
import { PrintButton } from '@/features/trips/components/print-button'
import { TripFormDialog } from '@/features/trips/components/trip-form-dialog'
import { TripPassengerList } from '@/features/trips/components/trip-passenger-list'
import { TripQrDialog } from '@/features/trips/components/trip-qr-dialog'
import { TripStatusSelect } from '@/features/trips/components/trip-status-select'
import { getTrip, listTripPassengers } from '@/features/trips/queries'
import { listActiveVehicles } from '@/features/vehicles/queries'
import {
  formatCurrency,
  formatDateTime,
  formatPhone,
  formatPlate,
  formatRelativeDateTime,
} from '@/lib/formatters'

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin()
  const trip = await getTrip((await params).id)
  return { title: trip ? `${trip.code} · ${trip.route_name}` : 'Viagem' }
}

export default async function TripDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  // O layout já checa, mas layout não re-renderiza em navegação no cliente:
  // a barreira fica junto dos dados.
  await requireAdmin()

  const trip = await getTrip(id)
  if (!trip) notFound()

  const [passengers, routes, vehicles, drivers] = await Promise.all([
    listTripPassengers(id),
    listActiveRoutes(),
    listActiveVehicles(),
    listActiveDrivers(),
  ])

  const options = {
    routes: routes.map((r) => ({
      id: r.id,
      name: r.name,
      default_price: r.default_price,
      origin_state: r.origin_state,
      destination_state: r.destination_state,
    })),
    vehicles: vehicles.map((v) => ({
      id: v.id,
      plate: v.plate,
      brand: v.brand,
      model: v.model,
      capacity: v.capacity,
    })),
    drivers: drivers.map((d) => ({ id: d.id, full_name: d.full_name, phone: d.phone })),
  }

  // Da própria viagem (view), não de listActiveRoutes: com a rota inativada,
  // ela some da lista e o preço padrão virava 0.
  const routePrice = trip.route_default_price
  const isOpen = OPEN_TRIP_STATUSES.includes(trip.status)
  const occupancy = trip.seats_total > 0 ? (trip.passengers_count / trip.seats_total) * 100 : 0

  return (
    <div className="space-y-6">
      {/* Só isto vai para o papel. */}
      <PassengerManifest trip={trip} passengers={passengers} />

      <div className="no-print space-y-6">
        <div className="space-y-4">
          <Button variant="ghost" size="sm" asChild className="-ml-2">
            <Link href={ROUTES.trips}>
              <ArrowLeft className="size-4" aria-hidden />
              Viagens
            </Link>
          </Button>

          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-semibold tracking-tight">{trip.route_name}</h1>
                <span className="tabular rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                  {trip.code}
                </span>
              </div>
              <p className="text-sm text-muted-foreground">
                {formatRelativeDateTime(trip.departure_at)} ·{' '}
                {formatDateTime(trip.departure_at)}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <TripStatusSelect tripId={trip.id} status={trip.status} mode="admin" />
              <TripQrDialog code={trip.code} routeName={trip.route_name} />
              <PrintButton />
              <TripFormDialog
                trip={trip}
                options={options}
                trigger={<Button variant="outline">Editar</Button>}
              />
              <ConfirmDialog
                title="Excluir viagem?"
                description="A viagem sai das listagens. Se já houver passageiros, cancele-a em vez de excluir — assim o histórico e o financeiro são preservados."
                confirmLabel="Excluir"
                successMessage="Viagem excluída."
                action={deleteTrip}
                payload={{ id: trip.id }}
                trigger={
                  <Button variant="outline" size="icon" aria-label="Excluir viagem">
                    <Trash2 className="size-4" aria-hidden />
                  </Button>
                }
              />
            </div>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Passageiros"
            value={`${trip.passengers_count}/${trip.seats_total}`}
            icon={Users}
            hint={`${trip.seats_available} ${trip.seats_available === 1 ? 'assento livre' : 'assentos livres'}`}
          />
          <StatCard
            label="Embarcados"
            value={`${trip.boarded_count}/${trip.passengers_count}`}
            icon={Bus}
            hint={trip.absent_count > 0 ? `${trip.absent_count} ausente(s)` : undefined}
            accent="success"
          />
          <StatCard
            label="Receita"
            value={formatCurrency(trip.revenue)}
            icon={CircleDollarSign}
            accent="success"
          />
          <StatCard
            label="A receber"
            value={formatCurrency(trip.pending_amount)}
            icon={Clock}
            hint="pagamentos pendentes"
            accent={trip.pending_amount > 0 ? 'warning' : 'default'}
          />
        </div>

        <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
          <Card className="min-w-0">
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <div className="space-y-1">
                <CardTitle className="text-base">Lista de embarque</CardTitle>
                <div className="flex items-center gap-2">
                  <Progress value={occupancy} className="h-1.5 w-24" />
                  <span className="tabular text-xs text-muted-foreground">
                    {occupancy.toFixed(0)}% ocupada
                  </span>
                </div>
              </div>

              {isOpen && (
                <AddPassengerDialog
                  tripId={trip.id}
                  defaultPrice={routePrice}
                  seatsAvailable={trip.seats_available}
                />
              )}
            </CardHeader>

            <CardContent>
              <TripPassengerList passengers={passengers} />
            </CardContent>
          </Card>

          <Card className="h-fit">
            <CardHeader>
              <CardTitle className="text-base">Operação</CardTitle>
            </CardHeader>

            <CardContent className="space-y-4 text-sm">
              <InfoRow icon={User} label="Motorista">
                <p className="font-medium">{trip.driver_name}</p>
                {trip.driver_phone && (
                  <p className="tabular text-muted-foreground">
                    {formatPhone(trip.driver_phone)}
                  </p>
                )}
              </InfoRow>

              <InfoRow icon={Bus} label="Veículo">
                <p className="tabular font-medium">{formatPlate(trip.vehicle_plate)}</p>
                <p className="text-muted-foreground">
                  {trip.vehicle_brand} {trip.vehicle_model}
                </p>
              </InfoRow>

              <InfoRow icon={MapPin} label="Trajeto">
                <p className="font-medium">
                  {trip.origin_city}/{trip.origin_state} → {trip.destination_city}/
                  {trip.destination_state}
                </p>
                {trip.distance_km && (
                  <p className="tabular text-muted-foreground">{trip.distance_km} km</p>
                )}
              </InfoRow>

              {trip.notes && (
                <div className="border-t pt-4">
                  <p className="mb-1 text-xs font-medium text-muted-foreground">Observações</p>
                  <p className="whitespace-pre-wrap">{trip.notes}</p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}

function InfoRow({
  icon: Icon,
  label,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="flex gap-3">
      <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted">
        <Icon className="size-4 text-muted-foreground" />
      </div>
      <div className="min-w-0 space-y-0.5">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        {children}
      </div>
    </div>
  )
}
