import 'server-only'

import { and, asc, eq, getTableColumns, gte, inArray, isNull, lte, sql, type SQL } from 'drizzle-orm'
import type { AnyPgColumn } from 'drizzle-orm/pg-core'
import { z } from 'zod'
import { BOARDING_STATUS, PAYMENT_METHOD, TRIP_STATUS } from '@/core/constants'
import { db } from '@/db'
import { categories, transactions, vTripDetails, vTripPassengerDetails } from '@/db/schema'
import { endOfDayISO, formatCurrency, formatDate, startOfDayISO } from '@/lib/formatters'
import type { Report, ReportParams } from './types'
import { REPORT_TYPES } from './types'

/* -------------------------------------------------------------------------- */
/*                              Coleta dos dados                               */
/* -------------------------------------------------------------------------- */

const uuid = z.uuid()

/**
 * Filtro por id vindo da URL. Um valor que não é UUID não pode virar erro de
 * cast no Postgres (500) nem ser ignorado (o relatório sairia SEM o filtro que
 * a pessoa pediu): vira "nenhuma linha".
 */
function idFilter(column: AnyPgColumn, value: string | undefined): SQL | undefined {
  if (!value) return undefined
  return uuid.safeParse(value).success ? eq(column, value) : sql`false`
}

/** O recorte de viagens do relatório — reaproveitado como subconsulta. */
function tripsWhere(params: ReportParams): SQL | undefined {
  return and(
    gte(vTripDetails.departure_at, startOfDayISO(params.from)),
    lte(vTripDetails.departure_at, endOfDayISO(params.to)),
    idFilter(vTripDetails.driver_id, params.driver),
    idFilter(vTripDetails.vehicle_id, params.vehicle),
    idFilter(vTripDetails.route_id, params.route),
    idFilter(vTripDetails.id, params.trip),
  )
}

async function fetchTrips(params: ReportParams) {
  return db
    .select()
    .from(vTripDetails)
    .where(tripsWhere(params))
    .orderBy(asc(vTripDetails.departure_at), asc(vTripDetails.id))
}

/**
 * Passageiros das viagens do recorte, numa consulta só: o filtro de viagens vai
 * como subconsulta (`trip_id in (select id …)`), sem trazer ids para a memória.
 */
async function fetchTripPassengers(params: ReportParams) {
  return db
    .select()
    .from(vTripPassengerDetails)
    .where(
      inArray(
        vTripPassengerDetails.trip_id,
        db.select({ id: vTripDetails.id }).from(vTripDetails).where(tripsWhere(params)),
      ),
    )
    .orderBy(asc(vTripPassengerDetails.full_name), asc(vTripPassengerDetails.id))
}

async function fetchTransactions(params: ReportParams) {
  return db
    .select({
      ...getTableColumns(transactions),
      category_name: sql<string>`coalesce(${categories.name}, '—')`,
    })
    .from(transactions)
    .leftJoin(categories, eq(categories.id, transactions.category_id))
    .where(
      and(
        isNull(transactions.deleted_at),
        gte(transactions.occurred_on, params.from),
        lte(transactions.occurred_on, params.to),
        idFilter(transactions.trip_id, params.trip),
      ),
    )
    .orderBy(asc(transactions.occurred_on), asc(transactions.id))
}

/* -------------------------------------------------------------------------- */
/*                         Montagem dos oito relatórios                        */
/* -------------------------------------------------------------------------- */

const sum = <T>(items: T[], pick: (item: T) => number) =>
  items.reduce((total, item) => total + pick(item), 0)

export async function buildReport(params: ReportParams): Promise<Report> {
  const period = `${formatDate(params.from)} a ${formatDate(params.to)}`

  const base = {
    title: REPORT_TYPES[params.type],
    subtitle: `Período: ${period}`,
    generatedAt: new Date().toISOString(),
  }

  /* ------------------------------- Financeiro ------------------------------ */

  if (params.type === 'financial') {
    const transactions = await fetchTransactions(params)

    const income = sum(
      transactions.filter((t) => t.type === 'income'),
      (t) => Number(t.amount),
    )
    const expense = sum(
      transactions.filter((t) => t.type === 'expense'),
      (t) => Number(t.amount),
    )

    return {
      ...base,
      subtitle: `${base.subtitle} · Lucro: ${formatCurrency(income - expense)}`,
      columns: [
        { key: 'occurred_on', label: 'Data', format: 'date' },
        { key: 'description', label: 'Descrição', width: 2.4 },
        { key: 'category_name', label: 'Categoria' },
        { key: 'type', label: 'Tipo' },
        { key: 'amount', label: 'Valor', align: 'right', format: 'currency' },
      ],
      rows: transactions.map((t) => ({
        occurred_on: t.occurred_on,
        description: t.description,
        category_name: t.category_name,
        type: t.type === 'income' ? 'Entrada' : 'Saída',
        // Saída entra negativa: assim a coluna SOMA para o lucro, e quem abre
        // no Excel não precisa montar fórmula com SE().
        amount: t.type === 'income' ? Number(t.amount) : -Number(t.amount),
      })),
      totals: {
        occurred_on: 'TOTAL',
        description: `${transactions.length} lançamento(s)`,
        amount: income - expense,
      },
    }
  }

  const trips = await fetchTrips(params)

  /* --------------------------------- Viagens ------------------------------- */

  if (params.type === 'trips') {
    return {
      ...base,
      columns: [
        { key: 'code', label: 'Código' },
        { key: 'departure_at', label: 'Partida', format: 'date' },
        { key: 'route_name', label: 'Rota', width: 2 },
        { key: 'driver_name', label: 'Motorista', width: 1.6 },
        { key: 'vehicle_plate', label: 'Veículo' },
        { key: 'passengers_count', label: 'Pax', align: 'right', format: 'number' },
        { key: 'boarded_count', label: 'Embarc.', align: 'right', format: 'number' },
        { key: 'revenue', label: 'Receita', align: 'right', format: 'currency' },
        { key: 'status', label: 'Status' },
      ],
      rows: trips.map((t) => ({
        code: t.code,
        departure_at: t.departure_at,
        route_name: t.route_name,
        driver_name: t.driver_name,
        vehicle_plate: t.vehicle_plate,
        passengers_count: t.passengers_count,
        boarded_count: t.boarded_count,
        revenue: Number(t.revenue),
        status: TRIP_STATUS[t.status].label,
      })),
      totals: {
        code: 'TOTAL',
        departure_at: `${trips.length} viagem(ns)`,
        passengers_count: sum(trips, (t) => t.passengers_count),
        boarded_count: sum(trips, (t) => t.boarded_count),
        revenue: sum(trips, (t) => Number(t.revenue)),
      },
    }
  }

  /* --------------------------- Lista de embarque --------------------------- */

  if (params.type === 'boarding') {
    const passengers = await fetchTripPassengers(params)
    const byTrip = new Map(trips.map((t) => [t.id, t]))
    // Mesma ordem das viagens (partida), e por nome dentro de cada viagem.
    const tripOrder = new Map(trips.map((t, index) => [t.id, index]))

    const rows = passengers
      .filter((p) => p.boarding_status !== 'cancelled')
      .sort((a, b) => (tripOrder.get(a.trip_id) ?? 0) - (tripOrder.get(b.trip_id) ?? 0))
      .map((p) => {
        const trip = byTrip.get(p.trip_id)
        return {
          trip: trip ? `${trip.code} · ${trip.route_name}` : '—',
          departure_at: trip?.departure_at ?? '',
          full_name: p.full_name,
          phone: p.phone,
          city: p.city,
          price: Number(p.price),
          payment_method: PAYMENT_METHOD[p.payment_method].label,
          boarding_status: BOARDING_STATUS[p.boarding_status].label,
        }
      })

    return {
      ...base,
      columns: [
        { key: 'trip', label: 'Viagem', width: 2 },
        { key: 'departure_at', label: 'Partida', format: 'date' },
        { key: 'full_name', label: 'Passageiro', width: 2 },
        { key: 'phone', label: 'Telefone' },
        { key: 'city', label: 'Cidade' },
        { key: 'price', label: 'Valor', align: 'right', format: 'currency' },
        { key: 'payment_method', label: 'Pagamento' },
        { key: 'boarding_status', label: 'Embarque' },
      ],
      rows,
      totals: {
        trip: 'TOTAL',
        departure_at: `${rows.length} passageiro(s)`,
        price: sum(rows, (r) => r.price),
      },
    }
  }

  /* ------------------- Agregações: motorista / veículo / rota --------------- */

  const groupers = {
    drivers: {
      key: (t: (typeof trips)[number]) => t.driver_id,
      label: (t: (typeof trips)[number]) => t.driver_name,
      column: 'Motorista',
    },
    vehicles: {
      key: (t: (typeof trips)[number]) => t.vehicle_id,
      label: (t: (typeof trips)[number]) => `${t.vehicle_plate} · ${t.vehicle_model}`,
      column: 'Veículo',
    },
    routes: {
      key: (t: (typeof trips)[number]) => t.route_id,
      label: (t: (typeof trips)[number]) => t.route_name,
      column: 'Rota',
    },
  } as const

  if (params.type in groupers) {
    const grouper = groupers[params.type as keyof typeof groupers]
    const groups = new Map<
      string,
      { label: string; trips: number; passengers: number; boarded: number; revenue: number }
    >()

    for (const trip of trips) {
      const id = grouper.key(trip)
      const current = groups.get(id) ?? {
        label: grouper.label(trip),
        trips: 0,
        passengers: 0,
        boarded: 0,
        revenue: 0,
      }

      current.trips += 1
      current.passengers += trip.passengers_count
      current.boarded += trip.boarded_count
      current.revenue += Number(trip.revenue)
      groups.set(id, current)
    }

    const rows = [...groups.values()]
      .sort((a, b) => b.revenue - a.revenue)
      .map((g) => ({
        label: g.label,
        trips: g.trips,
        passengers: g.passengers,
        boarded: g.boarded,
        revenue: g.revenue,
        // Ticket médio: o número que diz se a rota vale a pena, não o total bruto.
        ticket: g.passengers > 0 ? g.revenue / g.passengers : 0,
      }))

    return {
      ...base,
      columns: [
        { key: 'label', label: grouper.column, width: 2.4 },
        { key: 'trips', label: 'Viagens', align: 'right', format: 'number' },
        { key: 'passengers', label: 'Passageiros', align: 'right', format: 'number' },
        { key: 'boarded', label: 'Embarcados', align: 'right', format: 'number' },
        { key: 'revenue', label: 'Receita', align: 'right', format: 'currency' },
        { key: 'ticket', label: 'Ticket médio', align: 'right', format: 'currency' },
      ],
      rows,
      totals: {
        label: 'TOTAL',
        trips: sum(rows, (r) => r.trips),
        passengers: sum(rows, (r) => r.passengers),
        boarded: sum(rows, (r) => r.boarded),
        revenue: sum(rows, (r) => r.revenue),
        ticket:
          sum(rows, (r) => r.passengers) > 0
            ? sum(rows, (r) => r.revenue) / sum(rows, (r) => r.passengers)
            : 0,
      },
    }
  }

  /* --------------------- Agregações: cidade / passageiro -------------------- */

  const passengers = await fetchTripPassengers(params)
  const active = passengers.filter((p) => p.boarding_status !== 'cancelled')

  if (params.type === 'cities') {
    const groups = new Map<string, { city: string; passengers: number; revenue: number }>()

    for (const p of active) {
      const key = p.city.toLowerCase()
      const current = groups.get(key) ?? { city: p.city, passengers: 0, revenue: 0 }
      current.passengers += 1
      current.revenue += Number(p.price)
      groups.set(key, current)
    }

    const rows = [...groups.values()]
      .sort((a, b) => b.passengers - a.passengers)
      .map((g) => ({
        city: g.city,
        passengers: g.passengers,
        revenue: g.revenue,
        ticket: g.passengers > 0 ? g.revenue / g.passengers : 0,
      }))

    return {
      ...base,
      columns: [
        { key: 'city', label: 'Cidade', width: 2.4 },
        { key: 'passengers', label: 'Passageiros', align: 'right', format: 'number' },
        { key: 'revenue', label: 'Receita', align: 'right', format: 'currency' },
        { key: 'ticket', label: 'Ticket médio', align: 'right', format: 'currency' },
      ],
      rows,
      totals: {
        city: 'TOTAL',
        passengers: sum(rows, (r) => r.passengers),
        revenue: sum(rows, (r) => r.revenue),
      },
    }
  }

  // params.type === 'passengers'
  const groups = new Map<
    string,
    { name: string; phone: string; city: string; trips: number; revenue: number }
  >()

  for (const p of active) {
    const current = groups.get(p.passenger_id) ?? {
      name: p.full_name,
      phone: p.phone,
      city: p.city,
      trips: 0,
      revenue: 0,
    }
    current.trips += 1
    current.revenue += Number(p.price)
    groups.set(p.passenger_id, current)
  }

  const rows = [...groups.values()]
    .sort((a, b) => b.trips - a.trips || b.revenue - a.revenue)
    .map((g) => ({
      name: g.name,
      phone: g.phone,
      city: g.city,
      trips: g.trips,
      revenue: g.revenue,
    }))

  return {
    ...base,
    columns: [
      { key: 'name', label: 'Passageiro', width: 2.4 },
      { key: 'phone', label: 'Telefone' },
      { key: 'city', label: 'Cidade' },
      { key: 'trips', label: 'Viagens', align: 'right', format: 'number' },
      { key: 'revenue', label: 'Total gasto', align: 'right', format: 'currency' },
    ],
    rows,
    totals: {
      name: 'TOTAL',
      phone: `${rows.length} passageiro(s)`,
      trips: sum(rows, (r) => r.trips),
      revenue: sum(rows, (r) => r.revenue),
    },
  }
}
