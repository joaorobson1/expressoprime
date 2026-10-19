import { z } from 'zod'

/**
 * Um relatório é sempre a MESMA forma: título, colunas, linhas e totais.
 *
 * É isso que permite existir um único gerador de PDF e um único gerador de
 * Excel para os oito relatórios. Acrescentar um nono relatório é escrever uma
 * função que devolve este formato — nada no export muda.
 */

export type CellValue = string | number

export interface ReportColumn {
  key: string
  label: string
  align?: 'left' | 'right'
  /** Como a célula é renderizada no PDF/Excel e no preview. */
  format?: 'text' | 'currency' | 'date' | 'number'
  /** Largura relativa no PDF (1 = padrão). */
  width?: number
}

export interface Report {
  title: string
  subtitle: string
  columns: ReportColumn[]
  rows: Record<string, CellValue>[]
  /** Linha de totais (opcional) — some no rodapé da tabela. */
  totals?: Record<string, CellValue>
  generatedAt: string
}

export const REPORT_TYPES = {
  trips: 'Viagens',
  financial: 'Financeiro',
  drivers: 'Por motorista',
  vehicles: 'Por veículo',
  routes: 'Por rota',
  cities: 'Por cidade',
  passengers: 'Por passageiro',
  boarding: 'Lista de embarque',
} as const

export type ReportType = keyof typeof REPORT_TYPES

export const reportParamsSchema = z.object({
  type: z.enum(
    Object.keys(REPORT_TYPES) as [ReportType, ...ReportType[]],
  ),
  // 'YYYY-MM-DD': o valor vai para o banco — texto livre viraria erro de cast.
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe a data inicial.'),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe a data final.'),
  driver: z.string().optional(),
  vehicle: z.string().optional(),
  route: z.string().optional(),
  trip: z.string().optional(),
})

export type ReportParams = z.infer<typeof reportParamsSchema>

export const REPORT_OPTIONS = (
  Object.entries(REPORT_TYPES) as [ReportType, string][]
).map(([value, label]) => ({ value, label }))
