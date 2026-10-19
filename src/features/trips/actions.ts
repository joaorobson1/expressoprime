'use server'

import { and, count, eq, isNull, ne, sql } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { action } from '@/core/action'
import { ROUTES } from '@/core/constants'
import { AppError, ForbiddenError, NotFoundError } from '@/core/errors'
import { withUser } from '@/db'
import { checkins, passengers, tripPassengers, trips } from '@/db/schema'
import type { BoardingStatus } from '@/types/database.types'
import { actorOf, lockTripForUser } from './access'
import {
  addTripPassengerSchema,
  removeTripPassengerSchema,
  setBoardingSchema,
  tripDeleteSchema,
  tripSchema,
  tripStatusUpdateSchema,
  tripUpdateSchema,
  updateTripPassengerSchema,
} from './schemas'
import { canDriverTransition, isOpenTripStatus } from './status-machine'

/* -------------------------------------------------------------------------- */
/*                                   Viagem                                    */
/* -------------------------------------------------------------------------- */

export const createTrip = action({
  role: 'admin',
  schema: tripSchema,
  handler: async (input, { user }) => {
    // `code` e `seats_total` são preenchidos pelos triggers (código curto e
    // snapshot da lotação do veículo). Não os envie daqui.
    const [row] = await withUser(user.id, (tx) =>
      tx
        .insert(trips)
        .values({ ...input, created_by: user.id })
        .returning({ id: trips.id }),
    )

    revalidatePath(ROUTES.trips)
    revalidatePath(ROUTES.dashboard)
    return { id: row.id }
  },
})

export const updateTrip = action({
  role: 'admin',
  schema: tripUpdateSchema,
  handler: async ({ id, ...input }, { user }) => {
    const rows = await withUser(user.id, (tx) =>
      tx
        .update(trips)
        .set(input)
        .where(and(eq(trips.id, id), isNull(trips.deleted_at)))
        .returning({ id: trips.id }),
    )
    if (rows.length === 0) throw new NotFoundError('Viagem')

    revalidatePath(ROUTES.trips)
    revalidatePath(ROUTES.trip(id))
    revalidatePath(ROUTES.driverHome)
    revalidatePath(ROUTES.driverTrip(id))
    revalidatePath(ROUTES.dashboard)
  },
})

/**
 * Mudança de status.
 *
 * Ação separada do update completo porque o MOTORISTA também a executa — ele
 * inicia e encerra a própria viagem, mas não pode remarcar, trocar o veículo,
 * cancelar nem reabrir. Para ele vale a máquina de estados de `status-machine`;
 * o admin troca livremente.
 */
export const updateTripStatus = action({
  schema: tripStatusUpdateSchema,
  handler: async ({ id, status }, { user }) => {
    const actor = actorOf(user)

    await withUser(user.id, async (tx) => {
      const trip = await lockTripForUser(tx, user, id)
      if (trip.status === status) return // reenvio / duplo toque: nada a fazer

      if (actor.kind === 'driver' && !canDriverTransition(trip.status, status)) {
        throw new ForbiddenError(
          status === 'cancelled' || trip.status === 'cancelled' || trip.status === 'completed'
            ? 'Cancelar ou reabrir uma viagem é feito pela administração.'
            : 'Esta mudança de status não é permitida.',
        )
      }

      await tx.update(trips).set({ status }).where(eq(trips.id, id))
    })

    revalidatePath(ROUTES.trips)
    revalidatePath(ROUTES.trip(id))
    revalidatePath(ROUTES.driverHome)
    revalidatePath(ROUTES.driverTrips)
    revalidatePath(ROUTES.driverTrip(id))
    revalidatePath(ROUTES.dashboard)
  },
})

export const deleteTrip = action({
  role: 'admin',
  schema: tripDeleteSchema,
  handler: async ({ id }, { user }) => {
    await withUser(user.id, async (tx) => {
      const [{ total }] = await tx
        .select({ total: count() })
        .from(tripPassengers)
        .where(and(eq(tripPassengers.trip_id, id), ne(tripPassengers.boarding_status, 'cancelled')))

      if (total > 0) {
        throw new AppError(
          `Esta viagem tem ${total} passageiro(s). Cancele a viagem em vez de excluí-la — assim o histórico e o financeiro são preservados.`,
        )
      }

      const rows = await tx
        .update(trips)
        .set({ deleted_at: new Date().toISOString() })
        .where(and(eq(trips.id, id), isNull(trips.deleted_at)))
        .returning({ id: trips.id })

      if (rows.length === 0) throw new NotFoundError('Viagem')
    })

    revalidatePath(ROUTES.trips)
    revalidatePath(ROUTES.dashboard)
  },
})

/* -------------------------------------------------------------------------- */
/*                          Passageiros da viagem                              */
/* -------------------------------------------------------------------------- */

/**
 * Adiciona passageiro à viagem.
 *
 * Sem papel definido: o MOTORISTA também cadastra passageiro na estrada, mas só
 * na viagem dele e só com ela aberta.
 *
 * Tudo acontece dentro de `add_passenger_to_trip` — uma única transação que
 * (1) encontra ou cria o passageiro, deduplicando por CPF, e (2) o vincula à
 * viagem. O trigger de receita cria a entrada financeira automaticamente.
 */
export const addPassengerToTrip = action({
  schema: addTripPassengerSchema,
  handler: async (input, { user }) => {
    const actor = actorOf(user)

    const row = await withUser(user.id, async (tx) => {
      const trip = await lockTripForUser(tx, user, input.trip_id)
      if (!isOpenTripStatus(trip.status)) {
        throw new AppError('Esta viagem não está aberta para venda.')
      }

      // A função reativa uma passagem cancelada do mesmo passageiro. Para o
      // motorista isso desfaria um cancelamento da administração — bloqueamos
      // replicando a mesma deduplicação (CPF; senão telefone + nome).
      if (actor.kind === 'driver') {
        const match = input.cpf
          ? eq(passengers.cpf, input.cpf)
          : and(
              eq(passengers.phone, input.phone),
              sql`public.f_unaccent(lower(${passengers.full_name})) = public.f_unaccent(lower(${input.full_name}))`,
            )
        const [cancelled] = await tx
          .select({ id: tripPassengers.id })
          .from(tripPassengers)
          .innerJoin(passengers, eq(passengers.id, tripPassengers.passenger_id))
          .where(
            and(
              eq(tripPassengers.trip_id, input.trip_id),
              eq(tripPassengers.boarding_status, 'cancelled'),
              isNull(passengers.deleted_at),
              match,
            ),
          )
          .limit(1)
        if (cancelled) {
          throw new ForbiddenError(
            'A passagem deste passageiro foi cancelada pela administração. Procure a administração para reativá-la.',
          )
        }
      }

      const result = await tx.execute<{ id: string }>(sql`
        select id from public.add_passenger_to_trip(
          p_trip_id        => ${input.trip_id}::uuid,
          p_full_name      => ${input.full_name}::text,
          p_phone          => ${input.phone}::text,
          p_city           => ${input.city}::text,
          p_price          => ${input.price}::numeric,
          p_payment_method => ${input.payment_method}::public.payment_method,
          p_cpf            => ${input.cpf}::text,
          p_address        => ${input.address}::text,
          p_notes          => ${input.notes}::text,
          p_pickup_point   => ${input.pickup_point}::text
        )
      `)
      return result.rows[0]
    })

    if (!row) throw new AppError('Não foi possível adicionar o passageiro.')

    revalidatePath(ROUTES.trip(input.trip_id))
    revalidatePath(ROUTES.driverTrip(input.trip_id))
    revalidatePath(ROUTES.driverCheckin(input.trip_id))
    revalidatePath(ROUTES.finance)
    revalidatePath(ROUTES.dashboard)

    return { id: row.id }
  },
})

export const updateTripPassenger = action({
  role: 'admin',
  schema: updateTripPassengerSchema,
  handler: async ({ id, ...input }, { user }) => {
    const [row] = await withUser(user.id, (tx) =>
      tx
        .update(tripPassengers)
        .set(input)
        .where(eq(tripPassengers.id, id))
        .returning({ trip_id: tripPassengers.trip_id }),
    )
    if (!row) throw new NotFoundError('Passageiro na viagem')

    revalidatePath(ROUTES.trip(row.trip_id))
    revalidatePath(ROUTES.driverTrip(row.trip_id))
    revalidatePath(ROUTES.finance)
  },
})

/**
 * Remove o passageiro da viagem.
 *
 * Marca como `cancelled` em vez de apagar: o assento é liberado, a receita é
 * removida pelo trigger, mas fica o registro de que a pessoa desistiu — e o
 * `checkins` guarda quem cancelou e quando.
 */
export const removeTripPassenger = action({
  role: 'admin',
  schema: removeTripPassengerSchema,
  handler: async ({ id }, { user }) => {
    const [row] = await withUser(user.id, (tx) =>
      tx
        .update(tripPassengers)
        .set({ boarding_status: 'cancelled' })
        .where(eq(tripPassengers.id, id))
        .returning({ trip_id: tripPassengers.trip_id }),
    )
    if (!row) throw new NotFoundError('Passageiro na viagem')

    revalidatePath(ROUTES.trip(row.trip_id))
    revalidatePath(ROUTES.driverTrip(row.trip_id))
    revalidatePath(ROUTES.driverCheckin(row.trip_id))
    revalidatePath(ROUTES.finance)
    revalidatePath(ROUTES.dashboard)
  },
})

/**
 * Check-in.
 *
 * Passa por `set_boarding_status`, que é IDEMPOTENTE: a fila offline do
 * motorista reenvia o mesmo evento quando a rede volta, e o `client_event_id`
 * impede que o embarque seja registrado duas vezes.
 *
 * Regras (o servidor é a barreira — não há RLS):
 *  - só em viagem aberta (agendada, em embarque ou em andamento);
 *  - motorista: só na viagem dele, nunca cancela passagem e nunca mexe numa
 *    passagem já cancelada pela administração.
 */
export const setBoardingStatus = action({
  schema: setBoardingSchema,
  handler: async (input, { user }) => {
    const actor = actorOf(user)

    const row = await withUser(user.id, async (tx) => {
      const [current] = await tx
        .select({
          id: tripPassengers.id,
          trip_id: tripPassengers.trip_id,
          boarding_status: tripPassengers.boarding_status,
        })
        .from(tripPassengers)
        .where(eq(tripPassengers.id, input.trip_passenger_id))
        .limit(1)

      if (!current) throw new NotFoundError('Passageiro na viagem')

      const trip = await lockTripForUser(tx, user, current.trip_id)

      // Reenvio de um evento já aplicado: devolve o estado atual, sem reavaliar
      // regras (o mundo pode ter mudado desde o toque, mas aquele toque valeu).
      if (input.client_event_id) {
        const [seen] = await tx
          .select({ id: checkins.id })
          .from(checkins)
          .where(eq(checkins.client_event_id, input.client_event_id))
          .limit(1)
        if (seen) return current
      }

      if (!isOpenTripStatus(trip.status)) {
        throw new AppError('Esta viagem já foi encerrada ou cancelada. O check-in não pode mais ser alterado.')
      }

      if (actor.kind === 'driver') {
        if (input.status === 'cancelled') {
          throw new ForbiddenError('Cancelar passagem é feito pela administração.')
        }
        if (current.boarding_status === 'cancelled') {
          throw new ForbiddenError('Passagem cancelada pela administração.')
        }
      }

      if (current.boarding_status === input.status) return current

      const result = await tx.execute<{ id: string; trip_id: string; boarding_status: BoardingStatus }>(sql`
        select id, trip_id, boarding_status from public.set_boarding_status(
          p_trip_passenger_id => ${input.trip_passenger_id}::uuid,
          p_status            => ${input.status}::public.boarding_status,
          p_client_event_id   => ${input.client_event_id ?? null}::uuid,
          p_method            => ${input.method}::public.checkin_method
        )
      `)
      return result.rows[0] ?? current
    })

    revalidatePath(ROUTES.trip(row.trip_id))
    revalidatePath(ROUTES.driverTrip(row.trip_id))
    revalidatePath(ROUTES.driverCheckin(row.trip_id))

    return { id: row.id, trip_id: row.trip_id, boarding_status: row.boarding_status }
  },
})
