import 'server-only'

import { count, ilike, sql, type SQL } from 'drizzle-orm'
import type { AnyPgColumn, PgTable, PgView } from 'drizzle-orm/pg-core'
import { paginate, type ListParams, type Paginated } from '@/core/pagination'
import { db } from '.'

/**
 * Termo de busca para ILIKE, com `%`, `_` e `\` escapados — o texto do usuário
 * nunca vira curinga. (No PostgREST isto era manual e frágil; aqui o valor vai
 * como parâmetro, então também não existe injeção.)
 */
export function contains(column: AnyPgColumn | SQL, term: string): SQL {
  const escaped = term.replace(/[\\%_]/g, (m) => `\\${m}`)
  return ilike(column, `%${escaped}%`)
}

/** Busca que ignora acentos: "jose" encontra "José". */
export function containsUnaccent(column: AnyPgColumn | SQL, term: string): SQL {
  const escaped = term.replace(/[\\%_]/g, (m) => `\\${m}`)
  return sql`public.f_unaccent(${column}) ilike public.f_unaccent(${`%${escaped}%`})`
}

/**
 * Listagem paginada: busca a página e o total em paralelo.
 *
 * Se a página pedida passou do fim (ex.: excluiu o último item da página 3),
 * devolve a última página existente em vez de uma tabela vazia.
 */
export async function listPage<T>(
  params: ListParams,
  source: PgTable | PgView,
  where: SQL | undefined,
  fetch: (limit: number, offset: number) => Promise<T[]>,
): Promise<Paginated<T>> {
  const [{ total }] = await db.select({ total: count() }).from(source).where(where)

  const pageCount = Math.max(1, Math.ceil(total / params.perPage))
  const page = Math.min(params.page, pageCount)
  const rows = await fetch(params.perPage, (page - 1) * params.perPage)

  return paginate(rows, total, { ...params, page })
}
