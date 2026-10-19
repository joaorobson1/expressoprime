import { Bus } from 'lucide-react'
import { DataTable } from '@/components/data-table/data-table'
import { FilterSelect } from '@/components/data-table/filter-select'
import { SearchInput } from '@/components/data-table/search-input'
import { EmptyState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { ROUTES, TRIP_STATUS_OPTIONS } from '@/core/constants'
import { parseListParams } from '@/core/pagination'
import { requireAdmin } from '@/features/auth/queries'
import { listActiveDrivers } from '@/features/drivers/queries'
import { listActiveRoutes } from '@/features/routes/queries'
import { tripColumns } from '@/features/trips/components/trip-columns'
import { TripFormDialog } from '@/features/trips/components/trip-form-dialog'
import { listTrips, TRIP_SORTS } from '@/features/trips/queries'
import { listActiveVehicles } from '@/features/vehicles/queries'

export const metadata = { title: 'Viagens' }

export default async function TripsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  // O layout já checa, mas a barreira fica junto dos dados.
  await requireAdmin()

  const params = parseListParams(await searchParams, {
    allowedSorts: [...TRIP_SORTS],
    filterKeys: ['status', 'driver', 'from', 'to'],
  })

  // As quatro consultas são independentes — em série, seriam 4 round-trips.
  const [data, routes, vehicles, drivers] = await Promise.all([
    listTrips(params),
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

  const canCreate = routes.length > 0 && vehicles.length > 0 && drivers.length > 0

  return (
    <div className="space-y-6">
      <PageHeader
        title="Viagens"
        description="Cada viagem tem rota, veículo, motorista e a própria lista de embarque."
        action={canCreate ? <TripFormDialog options={options} /> : undefined}
      />

      <DataTable
        columns={tripColumns}
        data={data}
        perPage={params.perPage}
        rowHrefPrefix={ROUTES.trips}
        toolbar={
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <SearchInput placeholder="Buscar por código, rota, motorista ou placa…" />
            <FilterSelect
              param="status"
              placeholder="Status"
              allLabel="Todos os status"
              options={TRIP_STATUS_OPTIONS}
            />
            <FilterSelect
              param="driver"
              placeholder="Motorista"
              allLabel="Todos os motoristas"
              options={drivers.map((d) => ({ value: d.id, label: d.full_name }))}
            />
          </div>
        }
        empty={
          <EmptyState
            icon={Bus}
            title="Nenhuma viagem criada"
            description={
              canCreate
                ? 'Crie a primeira viagem para começar a vender passagens.'
                : 'Antes de criar uma viagem, cadastre pelo menos uma rota, um veículo e um motorista.'
            }
            action={canCreate ? <TripFormDialog options={options} /> : undefined}
          />
        }
      />
    </div>
  )
}
