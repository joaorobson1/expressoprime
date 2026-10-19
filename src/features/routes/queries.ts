import 'server-only'

import { and, asc, desc, eq, isNull, or, type SQL } from 'drizzle-orm'
import type { ListParams, Paginated } from '@/core/pagination'
import { db } from '@/db'
import { containsUnaccent, listPage } from '@/db/helpers'
import { routes } from '@/db/schema'
import type { Tables } from '@/types/database.types'

export type Route = Tables<'routes'>

export const ROUTE_SORTS = ['origin_city', 'destination_city', 'default_price', 'created_at'] as const
type RouteSort = (typeof ROUTE_SORTS)[number]

export async function listRoutes(params: ListParams): Promise<Paginated<Route>> {
  const conditions: (SQL | undefined)[] = [isNull(routes.deleted_at)]

  if (params.search) {
    conditions.push(
      or(
        containsUnaccent(routes.origin_city, params.search),
        containsUnaccent(routes.destination_city, params.search),
      ),
    )
  }

  if (params.filters.status === 'active') conditions.push(eq(routes.is_active, true))
  if (params.filters.status === 'inactive') conditions.push(eq(routes.is_active, false))

  const where = and(...conditions)
  const sort = params.sort as RouteSort | null
  const order = sort ? (params.dir === 'asc' ? asc(routes[sort]) : desc(routes[sort])) : asc(routes.origin_city)

  return listPage(params, routes, where, (limit, offset) =>
    db.select().from(routes).where(where).orderBy(order, asc(routes.id)).limit(limit).offset(offset),
  )
}

export async function listActiveRoutes(): Promise<Route[]> {
  return db
    .select()
    .from(routes)
    .where(and(isNull(routes.deleted_at), eq(routes.is_active, true)))
    .orderBy(asc(routes.origin_city), asc(routes.destination_city))
}
