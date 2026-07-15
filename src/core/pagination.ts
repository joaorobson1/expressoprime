import { PAGE_SIZE } from './constants'

/** Parâmetros de listagem, lidos da URL (a URL é o estado da tabela). */
export interface ListParams {
  page: number
  perPage: number
  search: string
  sort: string | null
  dir: 'asc' | 'desc'
  /** Filtros específicos de cada tela (status, categoria, período…). */
  filters: Record<string, string>
}

export interface Paginated<T> {
  rows: T[]
  total: number
  pageCount: number
  page: number
}

type RawParams = Record<string, string | string[] | undefined>

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

/**
 * Traduz os searchParams do Next em `ListParams`.
 *
 * Manter o estado da tabela na URL é o que permite compartilhar um link já
 * filtrado, voltar pelo botão do navegador e recarregar sem perder o contexto.
 */
export function parseListParams(
  raw: RawParams,
  options: { allowedSorts?: string[]; filterKeys?: string[] } = {},
): ListParams {
  const { allowedSorts = [], filterKeys = [] } = options

  const page = Math.max(1, Number(first(raw.page)) || 1)
  const perPage = Math.min(100, Math.max(5, Number(first(raw.perPage)) || PAGE_SIZE))
  const search = (first(raw.q) ?? '').trim()

  // Só aceitamos colunas conhecidas: `sort` vai direto para o `order()` do
  // PostgREST, e um valor arbitrário viraria erro de query (ou pior).
  const sortRaw = first(raw.sort) ?? null
  const sort = sortRaw && allowedSorts.includes(sortRaw) ? sortRaw : null
  const dir = first(raw.dir) === 'asc' ? 'asc' : 'desc'

  const filters: Record<string, string> = {}
  for (const key of filterKeys) {
    const value = first(raw[key])
    if (value) filters[key] = value
  }

  return { page, perPage, search, sort, dir, filters }
}

/** Intervalo `range()` do PostgREST (base 0, inclusivo nas duas pontas). */
export const rangeOf = ({ page, perPage }: ListParams): [number, number] => [
  (page - 1) * perPage,
  page * perPage - 1,
]

export function paginate<T>(rows: T[], total: number, params: ListParams): Paginated<T> {
  return {
    rows,
    total,
    pageCount: Math.max(1, Math.ceil(total / params.perPage)),
    page: params.page,
  }
}
