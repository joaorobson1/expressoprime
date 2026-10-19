import 'server-only'

import { and, asc, desc, eq, or, type SQL } from 'drizzle-orm'
import type { ListParams, Paginated } from '@/core/pagination'
import { db } from '@/db'
import { contains, containsUnaccent, listPage } from '@/db/helpers'
import { vDriverDetails } from '@/db/schema'
import { onlyDigits } from '@/lib/formatters'
import type { Views } from '@/types/database.types'

export type Driver = Views<'v_driver_details'>

export const DRIVER_SORTS = ['full_name', 'cnh_expires_at', 'created_at'] as const
type DriverSort = (typeof DRIVER_SORTS)[number]

// A view `v_driver_details` já exclui motoristas com `deleted_at`.

export async function listDrivers(params: ListParams): Promise<Paginated<Driver>> {
  const conditions: (SQL | undefined)[] = []

  if (params.search) {
    const digits = onlyDigits(params.search)
    conditions.push(
      or(
        containsUnaccent(vDriverDetails.full_name, params.search),
        contains(vDriverDetails.email, params.search),
        digits.length >= 3 ? contains(vDriverDetails.cpf, digits) : undefined,
      ),
    )
  }

  if (params.filters.status === 'active') conditions.push(eq(vDriverDetails.is_active, true))
  if (params.filters.status === 'inactive') conditions.push(eq(vDriverDetails.is_active, false))
  if (params.filters.status === 'cnh') conditions.push(eq(vDriverDetails.cnh_expired, true))

  const where = and(...conditions)
  const sort = params.sort as DriverSort | null
  const order = sort
    ? params.dir === 'asc'
      ? asc(vDriverDetails[sort])
      : desc(vDriverDetails[sort])
    : asc(vDriverDetails.full_name)

  return listPage(params, vDriverDetails, where, (limit, offset) =>
    db
      .select()
      .from(vDriverDetails)
      .where(where)
      .orderBy(order, asc(vDriverDetails.id))
      .limit(limit)
      .offset(offset),
  )
}

/** Motoristas que podem receber uma viagem. */
export async function listActiveDrivers(): Promise<Driver[]> {
  return db
    .select()
    .from(vDriverDetails)
    .where(eq(vDriverDetails.is_active, true))
    .orderBy(asc(vDriverDetails.full_name))
}
