import { Users } from 'lucide-react'
import { DataTable } from '@/components/data-table/data-table'
import { SearchInput } from '@/components/data-table/search-input'
import { EmptyState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { parseListParams } from '@/core/pagination'
import { passengerColumns } from '@/features/passengers/components/passenger-columns'
import { PassengerFormDialog } from '@/features/passengers/components/passenger-form-dialog'
import { listPassengers, PASSENGER_SORTS } from '@/features/passengers/queries'

export const metadata = { title: 'Passageiros' }

export default async function PassengersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const params = parseListParams(await searchParams, {
    allowedSorts: [...PASSENGER_SORTS],
    filterKeys: ['city'],
  })

  const data = await listPassengers(params)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Passageiros"
        description="Cadastro reaproveitado entre viagens — busque por nome, telefone ou CPF."
        action={<PassengerFormDialog />}
      />

      <DataTable
        columns={passengerColumns}
        data={data}
        perPage={params.perPage}
        toolbar={<SearchInput placeholder="Buscar por nome, telefone, CPF ou cidade…" />}
        empty={
          <EmptyState
            icon={Users}
            title="Nenhum passageiro cadastrado"
            description="Cadastre o primeiro passageiro ou deixe que o motorista cadastre direto na viagem."
            action={<PassengerFormDialog />}
          />
        }
      />
    </div>
  )
}
