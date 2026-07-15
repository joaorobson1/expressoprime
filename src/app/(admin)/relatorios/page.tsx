import { PageHeader } from '@/components/shared/page-header'
import { listActiveDrivers } from '@/features/drivers/queries'
import { ReportFilters } from '@/features/reports/components/report-filters'
import { ReportPreview } from '@/features/reports/components/report-preview'
import { buildReport } from '@/features/reports/queries'
import { reportParamsSchema } from '@/features/reports/types'
import { listActiveRoutes } from '@/features/routes/queries'
import { listActiveVehicles } from '@/features/vehicles/queries'

export const metadata = { title: 'Relatórios' }

/** Padrão: o mês corrente — o recorte que o dono da empresa olha todo dia. */
function defaultPeriod() {
  const now = new Date()
  const first = new Date(now.getFullYear(), now.getMonth(), 1)
  return {
    from: first.toISOString().slice(0, 10),
    to: now.toISOString().slice(0, 10),
  }
}

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const raw = await searchParams
  const period = defaultPeriod()

  const first = (value: string | string[] | undefined) =>
    Array.isArray(value) ? value[0] : value

  const params = reportParamsSchema.parse({
    type: first(raw.type) ?? 'trips',
    from: first(raw.from) || period.from,
    to: first(raw.to) || period.to,
    driver: first(raw.driver),
    vehicle: first(raw.vehicle),
    route: first(raw.route),
    trip: first(raw.trip),
  })

  const [report, drivers, vehicles, routes] = await Promise.all([
    buildReport(params),
    listActiveDrivers(),
    listActiveVehicles(),
    listActiveRoutes(),
  ])

  // Os mesmos parâmetros da prévia viram os do download: o arquivo baixado é
  // sempre exatamente aquilo que está na tela.
  const query = Object.fromEntries(
    Object.entries(params).filter(([, value]) => Boolean(value)),
  ) as Record<string, string>

  return (
    <div className="space-y-6">
      <PageHeader
        title="Relatórios"
        description="Oito recortes da operação, exportáveis em PDF e Excel."
      />

      <ReportFilters
        drivers={drivers.map((d) => ({ id: d.id, full_name: d.full_name }))}
        vehicles={vehicles.map((v) => ({ id: v.id, plate: v.plate }))}
        routes={routes.map((r) => ({ id: r.id, name: r.name }))}
        query={query}
      />

      <ReportPreview report={report} />
    </div>
  )
}
