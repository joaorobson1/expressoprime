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

const toDate = (v: string | Date): Date => (v instanceof Date ? v : new Date(v))

export const formatDate = (v: string | Date) => format(toDate(v), 'dd/MM/yyyy')
export const formatTime = (v: string | Date) => format(toDate(v), 'HH:mm')
export const formatDateTime = (v: string | Date) =>
  format(toDate(v), "dd/MM/yyyy 'às' HH:mm")
export const formatLongDate = (v: string | Date) =>
  format(toDate(v), "EEEE, d 'de' MMMM", { locale: ptBR })

/** "Hoje às 14:30" · "Amanhã às 07:00" · "12/08 às 07:00" */
export function formatRelativeDateTime(v: string | Date): string {
  const d = toDate(v)
  const time = format(d, 'HH:mm')
  if (isToday(d)) return `Hoje às ${time}`
  if (isTomorrow(d)) return `Amanhã às ${time}`
  return `${format(d, 'dd/MM')} às ${time}`
}

export const formatTimeAgo = (v: string | Date) =>
  formatDistanceToNow(toDate(v), { addSuffix: true, locale: ptBR })

/** Formata para o value de um `<input type="datetime-local">`. */
export const toDateTimeLocalValue = (v: string | Date) =>
  format(toDate(v), "yyyy-MM-dd'T'HH:mm")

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
