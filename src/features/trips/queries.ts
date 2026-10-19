import 'server-only'

import { and, asc, desc, eq, exists, gte, inArray, isNull, lte, ne, or, sql, type SQL } from 'drizzle-orm'
import { z } from 'zod'
import { OPEN_TRIP_STATUSES } from '@/core/constants'
import type { ListParams, Paginated } from '@/core/pagination'
import { db } from '@/db'
import { contains, containsUnaccent, listPage } from '@/db/helpers'
import { trips, vTripDetails, vTripPassengerDetails } from '@/db/schema'
import { endOfDayISO, startOfDayISO } from '@/lib/formatters'
import type { Views } from '@/types/database.types'
import { tripStatusSchema } from './schemas'

export type Trip = Views<'v_trip_details'>
export type TripPassenger = Views<'v_trip_passenger_details'>

export const TRIP_SORTS = ['departure_at', 'route_name', 'status', 'passengers_count'] as const
type TripSort = (typeof TRIP_SORTS)[number]

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const uuid = z.uuid()

/** Uma viagem que partiu há algumas horas ainda é "a atual". */
const CURRENT_TRIP_WINDOW_MS = 12 * 3600_000

/* -------------------------------------------------------------------------- */
/*                                   Admin                                     */
/* -------------------------------------------------------------------------- */

export async function listTrips(params: ListParams): Promise<Paginated<Trip>> {
  const conditions: (SQL | undefined)[] = []

  if (params.search) {
    conditions.push(
      or(
        contains(vTripDetails.code, params.search),
        containsUnaccent(vTripDetails.route_name, params.search),
        containsUnaccent(vTripDetails.driver_name, params.search),
        contains(vTripDetails.vehicle_plate, params.search),
      ),
    )
  }

  // O filtro vem da URL — só entra na query se for de fato um valor válido.
  const status = tripStatusSchema.safeParse(params.filters.status)
  if (status.success) conditions.push(eq(vTripDetails.status, status.data))

  const driver = uuid.safeParse(params.filters.driver)
  if (driver.success) conditions.push(eq(vTripDetails.driver_id, driver.data))

  // Sem offset, o Postgres lê o texto em UTC e o filtro "pula" 3 horas.
  if (params.filters.from && DATE_RE.test(params.filters.from)) {
    conditions.push(gte(vTripDetails.departure_at, startOfDayISO(params.filters.from)))
  }
  if (params.filters.to && DATE_RE.test(params.filters.to)) {
    conditions.push(lte(vTripDetails.departure_at, endOfDayISO(params.filters.to)))
  }

  const where = conditions.length > 0 ? and(...conditions) : undefined
  const sortColumn = vTripDetails[(params.sort as TripSort | null) ?? 'departure_at']
  const order = params.sort && params.dir === 'asc' ? asc(sortColumn) : desc(sortColumn)

  return listPage(params, vTripDetails, where, (limit, offset) =>
    db
      .select()
      .from(vTripDetails)
      .where(where)
      .orderBy(order, asc(vTripDetails.id))
      .limit(limit)
      .offset(offset),
  )
}

/** Viagem por id (a view já exclui as apagadas). Uso do ADMIN. */
export async function getTrip(id: string): Promise<Trip | null> {
  if (!uuid.safeParse(id).success) return null
  const [row] = await db.select().from(vTripDetails).where(eq(vTripDetails.id, id)).limit(1)
  return row ?? null
}

/**
 * Cancelados ficam por último, mas continuam visíveis: o motorista precisa
 * saber que a pessoa desistiu, senão fica esperando por ela na rodoviária.
 */
function sortManifest(rows: TripPassenger[]): TripPassenger[] {
  return [...rows].sort((a, b) => {
    const aCancelled = a.boarding_status === 'cancelled' ? 1 : 0
    const bCancelled = b.boarding_status === 'cancelled' ? 1 : 0
    if (aCancelled !== bCancelled) return aCancelled - bCancelled
    return a.full_name.localeCompare(b.full_name, 'pt-BR')
  })
}

/** Lista de embarque. Uso do ADMIN. */
export async function listTripPassengers(tripId: string): Promise<TripPassenger[]> {
  if (!uuid.safeParse(tripId).success) return []
  const rows = await db
    .select()
    .from(vTripPassengerDetails)
    .where(eq(vTripPassengerDetails.trip_id, tripId))
  return sortManifest(rows)
}

/* -------------------------------------------------------------------------- */
/*                                  Motorista                                  */
/*                                                                             */
/*  Sem RLS, o filtro por `driver_id` é a barreira. Toda leitura da área do    */
/*  motorista passa por estas funções — nunca pelas do admin acima.            */
/* -------------------------------------------------------------------------- */

/** Viagem do motorista. Viagem de outro motorista → null (a página dá notFound). */
export async function getDriverTrip(id: string, driverId: string): Promise<Trip | null> {
  if (!uuid.safeParse(id).success) return null
  const [row] = await db
    .select()
    .from(vTripDetails)
    .where(and(eq(vTripDetails.id, id), eq(vTripDetails.driver_id, driverId)))
    .limit(1)
  return row ?? null
}

/** Lista de embarque — só se a viagem pertence ao motorista (senão, lista vazia). */
export async function listDriverTripPassengers(
  tripId: string,
  driverId: string,
): Promise<TripPassenger[]> {
  if (!uuid.safeParse(tripId).success) return []
  const rows = await db
    .select()
    .from(vTripPassengerDetails)
    .where(
      and(
        eq(vTripPassengerDetails.trip_id, tripId),
        exists(
          db
            .select({ one: sql`1` })
            .from(trips)
            .where(
              and(eq(trips.id, tripId), eq(trips.driver_id, driverId), isNull(trips.deleted_at)),
            ),
        ),
      ),
    )
  return sortManifest(rows)
}

/** Todas as viagens do motorista, da mais recente para a mais antiga. */
export async function listDriverTrips(driverId: string, limit?: number): Promise<Trip[]> {
  const query = db
    .select()
    .from(vTripDetails)
    .where(eq(vTripDetails.driver_id, driverId))
    .orderBy(desc(vTripDetails.departure_at))
  return limit ? query.limit(limit) : query
}

const upcomingWhere = (driverId: string, excludeId?: string) =>
  and(
    eq(vTripDetails.driver_id, driverId),
    inArray(vTripDetails.status, OPEN_TRIP_STATUSES),
    // Uma viagem que partiu há 3h ainda é "a atual" — não pule para a de amanhã.
    gte(vTripDetails.departure_at, new Date(Date.now() - CURRENT_TRIP_WINDOW_MS).toISOString()),
    excludeId ? ne(vTripDetails.id, excludeId) : undefined,
  )

/** Próxima viagem do motorista: a mais próxima que ainda não terminou. */
export async function getNextDriverTrip(driverId: string): Promise<Trip | null> {
  const [row] = await db
    .select()
    .from(vTripDetails)
    .where(upcomingWhere(driverId))
    .orderBy(asc(vTripDetails.departure_at))
    .limit(1)
  return row ?? null
}

/** As próximas viagens abertas, da mais próxima para a mais distante. */
export async function listUpcomingDriverTrips(
  driverId: string,
  { limit = 3, excludeId }: { limit?: number; excludeId?: string } = {},
): Promise<Trip[]> {
  return db
    .select()
    .from(vTripDetails)
    .where(upcomingWhere(driverId, excludeId))
    .orderBy(asc(vTripDetails.departure_at))
    .limit(limit)
}
