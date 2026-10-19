import 'server-only'

import { and, asc, desc, eq, getTableColumns, gte, isNull, lte, sql, type SQL } from 'drizzle-orm'
import { z } from 'zod'
import type { ListParams, Paginated } from '@/core/pagination'
import { db } from '@/db'
import { containsUnaccent, listPage } from '@/db/helpers'
import {
  categories,
  transactions,
  vDashboardAdmin,
  vFinancialByCategory,
  vFinancialMonthly,
  vTripDetails,
} from '@/db/schema'
import { todayISO } from '@/lib/formatters'
import type { Tables, Views } from '@/types/database.types'
import { transactionTypeSchema } from './schemas'

export type Category = Tables<'categories'>
export type MonthlyPoint = Views<'v_financial_monthly'>
export type CategoryPoint = Views<'v_financial_by_category'>
export type FinanceSummary = Views<'v_dashboard_admin'>

/** Lançamento com o nome/cor da categoria já resolvidos. */
export interface TransactionRow extends Tables<'transactions'> {
  category_name: string
  category_color: string
}

export const TRANSACTION_SORTS = ['occurred_on', 'amount', 'description'] as const
type TransactionSort = (typeof TRANSACTION_SORTS)[number]

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/
const uuid = z.uuid()

/**
 * 1º dia do mês, `monthsAgo` meses atrás, contado a partir de HOJE EM BRASÍLIA.
 *
 * Aritmética em "ano*12 + mês" — nada de `Date.setMonth`: em 31/03, voltar um
 * mês com setMonth dava "31/02" = 03/03, e o gráfico perdia fevereiro.
 */
export function monthStartISO(monthsAgo = 0): string {
  const [y, m] = todayISO().split('-').map(Number) as [number, number]
  const index = y * 12 + (m - 1) - monthsAgo
  const year = Math.floor(index / 12)
  const month = (index % 12) + 1
  return `${year}-${String(month).padStart(2, '0')}-01`
}

export async function listCategories(): Promise<Category[]> {
  return db.select().from(categories).orderBy(asc(categories.type), asc(categories.name))
}

export async function listTransactions(params: ListParams): Promise<Paginated<TransactionRow>> {
  const conditions: (SQL | undefined)[] = [isNull(transactions.deleted_at)]

  if (params.search) conditions.push(containsUnaccent(transactions.description, params.search))

  const type = transactionTypeSchema.safeParse(params.filters.type)
  if (type.success) conditions.push(eq(transactions.type, type.data))

  // Valor inválido na URL não pode virar erro de cast no Postgres.
  const category = uuid.safeParse(params.filters.category)
  if (category.success) conditions.push(eq(transactions.category_id, category.data))

  if (params.filters.from && DATE_ONLY.test(params.filters.from)) {
    conditions.push(gte(transactions.occurred_on, params.filters.from))
  }
  if (params.filters.to && DATE_ONLY.test(params.filters.to)) {
    conditions.push(lte(transactions.occurred_on, params.filters.to))
  }

  const where = and(...conditions)

  const sort = params.sort as TransactionSort | null
  const order = sort
    ? [params.dir === 'asc' ? asc(transactions[sort]) : desc(transactions[sort])]
    : [desc(transactions.occurred_on), desc(transactions.created_at)]

  return listPage(params, transactions, where, (limit, offset) =>
    db
      .select({
        ...getTableColumns(transactions),
        category_name: sql<string>`coalesce(${categories.name}, '—')`,
        category_color: sql<string>`coalesce(${categories.color}, '#64748b')`,
      })
      .from(transactions)
      .leftJoin(categories, eq(categories.id, transactions.category_id))
      .where(where)
      .orderBy(...order, asc(transactions.id))
      .limit(limit)
      .offset(offset),
  )
}

/** Série mensal (receita, despesa, lucro) para o gráfico de barras. */
export async function getMonthlySeries(months = 6): Promise<MonthlyPoint[]> {
  return db
    .select()
    .from(vFinancialMonthly)
    .where(gte(vFinancialMonthly.month, monthStartISO(months - 1)))
    .orderBy(asc(vFinancialMonthly.month))
}

/** Composição das despesas do mês corrente (gráfico de rosca). */
export async function getExpenseBreakdown(): Promise<CategoryPoint[]> {
  return db
    .select()
    .from(vFinancialByCategory)
    .where(
      and(
        eq(vFinancialByCategory.type, 'expense'),
        eq(vFinancialByCategory.month, monthStartISO(0)),
      ),
    )
    .orderBy(desc(vFinancialByCategory.total))
}

export async function getFinanceSummary(): Promise<FinanceSummary> {
  const [row] = await db.select().from(vDashboardAdmin)
  return row!
}

/** Viagens recentes — para vincular uma despesa (combustível, pedágio) a uma delas. */
export async function listRecentTripsForSelect(limit = 50) {
  return db
    .select({
      id: vTripDetails.id,
      code: vTripDetails.code,
      route_name: vTripDetails.route_name,
      departure_at: vTripDetails.departure_at,
    })
    .from(vTripDetails)
    .orderBy(desc(vTripDetails.departure_at))
    .limit(limit)
}
