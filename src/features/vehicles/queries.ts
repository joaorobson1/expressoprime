import 'server-only'

import { and, asc, desc, eq, isNull, or, type SQL } from 'drizzle-orm'
import type { ListParams, Paginated } from '@/core/pagination'
import { db } from '@/db'
import { contains, listPage } from '@/db/helpers'
import { vehicles } from '@/db/schema'
import type { Tables } from '@/types/database.types'

export type Vehicle = Tables<'vehicles'>

export const VEHICLE_SORTS = ['plate', 'model', 'capacity', 'created_at'] as const
type VehicleSort = (typeof VEHICLE_SORTS)[number]

export async function listVehicles(params: ListParams): Promise<Paginated<Vehicle>> {
  const conditions: (SQL | undefined)[] = [isNull(vehicles.deleted_at)]

  if (params.search) {
    conditions.push(
      or(
        contains(vehicles.plate, params.search),
        contains(vehicles.brand, params.search),
        contains(vehicles.model, params.search),
      ),
    )
  }

  if (params.filters.status === 'active') conditions.push(eq(vehicles.is_active, true))
  if (params.filters.status === 'inactive') conditions.push(eq(vehicles.is_active, false))

  const where = and(...conditions)
  const sort = params.sort as VehicleSort | null
  const order = sort ? (params.dir === 'asc' ? asc(vehicles[sort]) : desc(vehicles[sort])) : asc(vehicles.plate)

  return listPage(params, vehicles, where, (limit, offset) =>
    db.select().from(vehicles).where(where).orderBy(order, asc(vehicles.id)).limit(limit).offset(offset),
  )
}

/** Veículos disponíveis para vincular a uma viagem. */
export async function listActiveVehicles(): Promise<Vehicle[]> {
  return db
    .select()
    .from(vehicles)
    .where(and(isNull(vehicles.deleted_at), eq(vehicles.is_active, true)))
    .orderBy(asc(vehicles.plate))
}
