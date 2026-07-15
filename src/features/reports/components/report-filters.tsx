'use client'

import { FileDown, FileSpreadsheet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useTableParams } from '@/hooks/use-table-params'
import { REPORT_OPTIONS } from '../types'

const ALL = '__all__'

/**
 * Filtros do relatório — uma linha só, acima de tudo que eles afetam.
 *
 * O estado vive na URL: o link de um relatório já filtrado pode ser
 * compartilhado, e os botões de export apenas reaproveitam esses mesmos
 * parâmetros na chamada da API.
 */
export function ReportFilters({
  drivers,
  vehicles,
  routes,
  query,
}: {
  drivers: { id: string; full_name: string }[]
  vehicles: { id: string; plate: string }[]
  routes: { id: string; name: string }[]
  /**
   * Os parâmetros JÁ RESOLVIDOS pelo servidor (com os defaults aplicados).
   * Não dá para receber uma função `exportHref` daqui: funções não atravessam
   * a fronteira servidor → cliente.
   */
  query: Record<string, string>
}) {
  const { get, setParams } = useTableParams()

  const type = get('type') || query.type
  const from = get('from') || query.from
  const to = get('to') || query.to

  const exportHref = (format: 'pdf' | 'excel') =>
    `/api/relatorios?${new URLSearchParams({ ...query, format }).toString()}`

  return (
    <Card>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <Field label="Relatório">
            <Select value={type} onValueChange={(value) => setParams({ type: value })}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {REPORT_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Field label="De">
            <Input
              type="date"
              value={from}
              onChange={(e) => setParams({ from: e.target.value })}
            />
          </Field>

          <Field label="Até">
            <Input
              type="date"
              value={to}
              onChange={(e) => setParams({ to: e.target.value })}
            />
          </Field>

          <Field label="Motorista">
            <FilterSelect
              value={get('driver')}
              onChange={(value) => setParams({ driver: value })}
              placeholder="Todos"
              options={drivers.map((d) => ({ value: d.id, label: d.full_name }))}
            />
          </Field>

          <Field label="Veículo">
            <FilterSelect
              value={get('vehicle')}
              onChange={(value) => setParams({ vehicle: value })}
              placeholder="Todos"
              options={vehicles.map((v) => ({ value: v.id, label: v.plate }))}
            />
          </Field>

          <Field label="Rota">
            <FilterSelect
              value={get('route')}
              onChange={(value) => setParams({ route: value })}
              placeholder="Todas"
              options={routes.map((r) => ({ value: r.id, label: r.name }))}
            />
          </Field>
        </div>

        <div className="flex flex-wrap gap-2 border-t pt-4">
          {/* Links diretos, não fetch: o navegador cuida do download, e um
              relatório grande não fica preso na memória da aba. */}
          <Button asChild>
            <a href={exportHref('pdf')} download>
              <FileDown className="size-4" aria-hidden />
              Baixar PDF
            </a>
          </Button>

          <Button variant="outline" asChild>
            <a href={exportHref('excel')} download>
              <FileSpreadsheet className="size-4" aria-hidden />
              Baixar Excel
            </a>
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      {children}
    </div>
  )
}

function FilterSelect({
  value,
  onChange,
  placeholder,
  options,
}: {
  value: string
  onChange: (value: string | null) => void
  placeholder: string
  options: { value: string; label: string }[]
}) {
  return (
    <Select
      value={value || ALL}
      onValueChange={(next) => onChange(next === ALL ? null : next)}
    >
      <SelectTrigger className="w-full">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{placeholder}</SelectItem>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
