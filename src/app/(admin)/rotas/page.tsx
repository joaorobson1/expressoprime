import { Map } from 'lucide-react'
import { DataTable } from '@/components/data-table/data-table'
import { SearchInput } from '@/components/data-table/search-input'
import { EmptyState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { parseListParams } from '@/core/pagination'
import { routeColumns } from '@/features/routes/components/route-columns'
import { RouteFormDialog } from '@/features/routes/components/route-form-dialog'
import { listRoutes, ROUTE_SORTS } from '@/features/routes/queries'

export const metadata = { title: 'Rotas' }

export default async function RoutesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const params = parseListParams(await searchParams, {
    allowedSorts: [...ROUTE_SORTS],
    filterKeys: ['status'],
  })

  const data = await listRoutes(params)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Rotas"
        description="Origem e destino das viagens, com o preço sugerido da passagem."
        action={<RouteFormDialog />}
      />

      <DataTable
        columns={routeColumns}
        data={data}
        perPage={params.perPage}
        toolbar={<SearchInput placeholder="Buscar por cidade de origem ou destino…" />}
        empty={
          <EmptyState
            icon={Map}
            title="Nenhuma rota cadastrada"
            description="Cadastre uma rota (ex.: Montes Claros → Belo Horizonte) para poder criar viagens."
            action={<RouteFormDialog />}
          />
        }
      />
    </div>
  )
}
