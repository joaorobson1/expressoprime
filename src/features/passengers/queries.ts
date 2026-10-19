import 'server-only'

import { and, asc, desc, eq, isNull, or, sql, type SQL } from 'drizzle-orm'
import type { ListParams, Paginated } from '@/core/pagination'
import { db } from '@/db'
import { contains, containsUnaccent, listPage } from '@/db/helpers'
import { passengers } from '@/db/schema'
import { onlyDigits } from '@/lib/formatters'
import type { Tables } from '@/types/database.types'

export type Passenger = Tables<'passengers'>

/** Colunas que a UI pode ordenar. Sem essa lista, `?sort=` viraria coluna arbitrária. */
export const PASSENGER_SORTS = ['full_name', 'city', 'created_at'] as const
type PassengerSort = (typeof PASSENGER_SORTS)[number]

export async function listPassengers(params: ListParams): Promise<Paginated<Passenger>> {
  const conditions: (SQL | undefined)[] = [isNull(passengers.deleted_at)]

  if (params.search) {
    // Nome OU cidade OU telefone OU CPF numa tacada. Se o termo tem dígitos,
    // procuramos também pelo número cru — o usuário digita "38 99999" com máscara.
    const digits = onlyDigits(params.search)
    conditions.push(
      or(
        containsUnaccent(passengers.full_name, params.search),
        containsUnaccent(passengers.city, params.search),
        digits.length >= 3 ? contains(passengers.phone, digits) : undefined,
        digits.length >= 3 ? contains(passengers.cpf, digits) : undefined,
      ),
    )
  }

  if (params.filters.city) {
    conditions.push(sql`public.f_unaccent(lower(${passengers.city})) = public.f_unaccent(lower(${params.filters.city}))`)
  }

  const where = and(...conditions)
  const sortColumn = passengers[(params.sort as PassengerSort | null) ?? 'created_at']
  const order = params.dir === 'asc' ? asc(sortColumn) : desc(sortColumn)

  return listPage(params, passengers, where, (limit, offset) =>
    db.select().from(passengers).where(where).orderBy(order, asc(passengers.id)).limit(limit).offset(offset),
  )
}

export async function getPassenger(id: string): Promise<Passenger | null> {
  const [row] = await db
    .select()
    .from(passengers)
    .where(and(eq(passengers.id, id), isNull(passengers.deleted_at)))
    .limit(1)
  return row ?? null
}

/** Cidades distintas (sem duplicar "Montes Claros" e "montes claros"). */
export async function listPassengerCities(): Promise<string[]> {
  const rows = await db
    .selectDistinctOn([sql`public.f_unaccent(lower(${passengers.city}))`], { city: passengers.city })
    .from(passengers)
    .where(isNull(passengers.deleted_at))
    .orderBy(sql`public.f_unaccent(lower(${passengers.city}))`)
  return rows.map((r) => r.city)
}
