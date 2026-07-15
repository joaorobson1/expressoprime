import { User } from 'lucide-react'
import { DataTable } from '@/components/data-table/data-table'
import { SearchInput } from '@/components/data-table/search-input'
import { EmptyState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { parseListParams } from '@/core/pagination'
import { driverColumns } from '@/features/drivers/components/driver-columns'
import { DriverFormDialog } from '@/features/drivers/components/driver-form-dialog'
import { DRIVER_SORTS, listDrivers } from '@/features/drivers/queries'

export const metadata = { title: 'Motoristas' }

export default async function DriversPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const params = parseListParams(await searchParams, {
    allowedSorts: [...DRIVER_SORTS],
    filterKeys: ['status'],
  })

  const data = await listDrivers(params)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Motoristas"
        description="Cada motorista tem login próprio e enxerga apenas as viagens dele."
        action={<DriverFormDialog />}
      />

      <DataTable
        columns={driverColumns}
        data={data}
        perPage={params.perPage}
        toolbar={<SearchInput placeholder="Buscar por nome, e-mail ou CPF…" />}
        empty={
          <EmptyState
            icon={User}
            title="Nenhum motorista cadastrado"
            description="Cadastre um motorista para poder atribuir viagens a ele."
            action={<DriverFormDialog />}
          />
        }
      />
    </div>
  )
}
