import { Truck } from 'lucide-react'
import { DataTable } from '@/components/data-table/data-table'
import { SearchInput } from '@/components/data-table/search-input'
import { EmptyState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { parseListParams } from '@/core/pagination'
import { vehicleColumns } from '@/features/vehicles/components/vehicle-columns'
import { VehicleFormDialog } from '@/features/vehicles/components/vehicle-form-dialog'
import { listVehicles, VEHICLE_SORTS } from '@/features/vehicles/queries'

export const metadata = { title: 'Veículos' }

export default async function VehiclesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const params = parseListParams(await searchParams, {
    allowedSorts: [...VEHICLE_SORTS],
    filterKeys: ['status'],
  })

  const data = await listVehicles(params)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Veículos"
        description="A frota. A lotação de cada veículo limita a venda de passagens."
        action={<VehicleFormDialog />}
      />

      <DataTable
        columns={vehicleColumns}
        data={data}
        perPage={params.perPage}
        toolbar={<SearchInput placeholder="Buscar por placa, marca ou modelo…" />}
        empty={
          <EmptyState
            icon={Truck}
            title="Nenhum veículo cadastrado"
            description="Cadastre um veículo para poder criar viagens."
            action={<VehicleFormDialog />}
          />
        }
      />
    </div>
  )
}
