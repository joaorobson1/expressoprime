import { TZDate, tz } from '@date-fns/tz'
import { format, formatDistanceToNow, isToday, isTomorrow } from 'date-fns'
import { ptBR } from 'date-fns/locale'

const TIMEZONE = 'America/Sao_Paulo'

/* -------------------------------------------------------------------------- */
/*                                   Dinheiro                                  */
/* -------------------------------------------------------------------------- */

const currency = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
})

/**
 * O Postgres devolve `numeric` como string para não perder precisão.
 * Aceitamos ambos e convertemos só na exibição.
 */
export function formatCurrency(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === '') return currency.format(0)
  const n = typeof value === 'string' ? Number(value) : value
  return currency.format(Number.isFinite(n) ? n : 0)
}

/** "1234,56" | "1.234,56" | "R$ 1.234,56" -> 1234.56 */
export function parseCurrency(input: string): number {
  const cleaned = input
    .replace(/[^\d,.-]/g, '')
    .replace(/\.(?=\d{3}(\D|$))/g, '')
    .replace(',', '.')
  const n = Number(cleaned)
  return Number.isFinite(n) ? n : 0
}

export function formatCompactCurrency(value: number | string): string {
  const n = typeof value === 'string' ? Number(value) : value
  if (Math.abs(n) < 1000) return formatCurrency(n)
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(n)
}

/* -------------------------------------------------------------------------- */
/*                                 Data e hora                                 */
/* -------------------------------------------------------------------------- */

/**
 * Toda data é exibida no horário de Brasília, rode onde rodar: o servidor da
 * Vercel está em UTC (a partida das 07:00 aparecia como 10:00) e o celular do
 * motorista pode estar em outro fuso.
 */
const inSP = { in: tz(TIMEZONE) }

/** 'YYYY-MM-DD' é data de calendário (vencimento, lançamento), não um instante. */
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/

/**
 * Monta o instante a partir de data/hora "de parede" em Brasília. (Não use
 * `new TZDate(string, tz)`: a string é lida como UTC antes de converter.)
 */
function wallClockInSP(date: string, time = '12:00'): Date {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number]
  const [h, min] = time.split(':').map(Number) as [number, number]
  return new Date(new TZDate(y, m - 1, d, h, min, TIMEZONE).getTime())
}

const toDate = (v: string | Date): Date => {
  if (v instanceof Date) return v
  // new Date('2026-10-01') é meia-noite UTC = 30/09 21:00 em Brasília.
  if (DATE_ONLY.test(v)) return wallClockInSP(v)
  return new Date(v)
}

const isValid = (d: Date) => !Number.isNaN(d.getTime())

/** Valor que não é data (ex.: linha de totais "TOTAL") volta como veio, sem lançar. */
function safeFormat(v: string | Date, pattern: string, options?: { locale?: typeof ptBR }) {
  const d = toDate(v)
  if (!isValid(d)) return typeof v === 'string' ? v : ''
  return format(d, pattern, { ...inSP, ...options })
}

export const formatDate = (v: string | Date) => safeFormat(v, 'dd/MM/yyyy')
export const formatTime = (v: string | Date) => safeFormat(v, 'HH:mm')
export const formatDateTime = (v: string | Date) => safeFormat(v, "dd/MM/yyyy 'às' HH:mm")
export const formatLongDate = (v: string | Date) =>
  safeFormat(v, "EEEE, d 'de' MMMM", { locale: ptBR })

/** "Hoje às 14:30" · "Amanhã às 07:00" · "12/08 às 07:00" */
export function formatRelativeDateTime(v: string | Date): string {
  const d = toDate(v)
  if (!isValid(d)) return typeof v === 'string' ? v : ''
  const time = format(d, 'HH:mm', inSP)
  if (isToday(d, inSP)) return `Hoje às ${time}`
  if (isTomorrow(d, inSP)) return `Amanhã às ${time}`
  return `${format(d, 'dd/MM', inSP)} às ${time}`
}

export const formatTimeAgo = (v: string | Date) =>
  formatDistanceToNow(toDate(v), { addSuffix: true, locale: ptBR })

/** Formata para o value de um `<input type="datetime-local">`. */
export const toDateTimeLocalValue = (v: string | Date) =>
  safeFormat(v, "yyyy-MM-dd'T'HH:mm")

/** Hoje em Brasília, 'YYYY-MM-DD' (toISOString() já é "amanhã" depois das 21h). */
export const todayISO = () => format(new Date(), 'yyyy-MM-dd', inSP)

/**
 * Converte o texto de um `<input type="datetime-local">` ("2026-07-13T07:30",
 * hora de Brasília, sem fuso) para ISO UTC. Não usa `new Date(v)`: no servidor
 * (UTC) isso gravaria a partida 3 horas adiantada.
 */
export function localDateTimeToISO(v: string): string {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(:\d{2})?$/.exec(v)
  return (m ? wallClockInSP(m[1]!, m[2]) : new Date(v)).toISOString()
}

/** Início do dia em Brasília, como ISO com offset — para filtros de período. */
export const startOfDayISO = (date: string) => `${date}T00:00:00-03:00`
/** Fim do dia em Brasília, como ISO com offset — para filtros de período. */
export const endOfDayISO = (date: string) => `${date}T23:59:59.999-03:00`

export { TIMEZONE }

/* -------------------------------------------------------------------------- */
/*                              Documentos e texto                             */
/* -------------------------------------------------------------------------- */

const digits = (v: string) => v.replace(/\D/g, '')

/** 12345678901 -> 123.456.789-01 */
export function formatCpf(value: string | null | undefined): string {
  if (!value) return '—'
  const d = digits(value).slice(0, 11)
  return d
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d{1,2})$/, '$1-$2')
}

/** 38999998888 -> (38) 99999-8888 */
export function formatPhone(value: string | null | undefined): string {
  if (!value) return '—'
  const d = digits(value).slice(0, 11)
  if (d.length <= 10) {
    return d.replace(/(\d{2})(\d{4})(\d{0,4})/, '($1) $2-$3').replace(/-$/, '')
  }
  return d.replace(/(\d{2})(\d{5})(\d{0,4})/, '($1) $2-$3').replace(/-$/, '')
}

/** ABC1D23 -> ABC-1D23 */
export function formatPlate(value: string | null | undefined): string {
  if (!value) return '—'
  const p = value.toUpperCase().replace(/[^A-Z0-9]/g, '')
  return p.length === 7 ? `${p.slice(0, 3)}-${p.slice(3)}` : p
}

/** Link direto para o WhatsApp, com DDI do Brasil. */
export function whatsappLink(phone: string): string {
  return `https://wa.me/55${digits(phone)}`
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/)
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase()
  return (parts[0]![0]! + parts.at(-1)![0]!).toUpperCase()
}

export const formatNumber = (v: number) => new Intl.NumberFormat('pt-BR').format(v)

export function formatPercent(value: number, fractionDigits = 1): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'percent',
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(value / 100)
}

export { digits as onlyDigits }
