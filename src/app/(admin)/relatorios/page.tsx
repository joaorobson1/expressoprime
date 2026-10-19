import { PageHeader } from '@/components/shared/page-header'
import { listActiveDrivers } from '@/features/drivers/queries'
import { ReportFilters } from '@/features/reports/components/report-filters'
import { ReportPreview } from '@/features/reports/components/report-preview'
import { buildReport } from '@/features/reports/queries'
import { reportParamsSchema } from '@/features/reports/types'
import { listActiveRoutes } from '@/features/routes/queries'
import { listActiveVehicles } from '@/features/vehicles/queries'
import { todayISO } from '@/lib/formatters'

export const metadata = { title: 'Relatórios' }

/** Padrão: o mês corrente — o recorte que o dono da empresa olha todo dia. */
function defaultPeriod() {
  // Em Brasília: com toISOString() o servidor (UTC) virava o dia às 21h, e às
  // 22h do dia 31 o período padrão era "01 a 01" do mês seguinte — vazio.
  const today = todayISO()
  return { from: `${today.slice(0, 8)}01`, to: today }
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

  const parsed = reportParamsSchema.safeParse({
    type: first(raw.type) ?? 'trips',
    from: first(raw.from) || period.from,
    to: first(raw.to) || period.to,
    driver: first(raw.driver),
    vehicle: first(raw.vehicle),
    route: first(raw.route),
    trip: first(raw.trip),
  })
  // URL adulterada (tipo ou data inválidos): volta ao padrão em vez de quebrar a página.
  const params = parsed.success ? parsed.data : { type: 'trips' as const, ...period }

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
