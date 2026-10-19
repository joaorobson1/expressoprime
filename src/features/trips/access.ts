import 'server-only'

import { and, eq, isNull } from 'drizzle-orm'
import { ForbiddenError, NotFoundError } from '@/core/errors'
import type { Tx } from '@/db'
import { trips } from '@/db/schema'
import type { SessionUser } from '@/features/auth/queries'
import type { TripStatus } from '@/types/database.types'

/**
 * Autorização sobre uma viagem — a barreira que antes era a RLS.
 *
 *  - admin: acesso a qualquer viagem não excluída;
 *  - motorista: só às viagens atribuídas a ELE (`driver_id = user.driverId`);
 *  - qualquer outro caso: ForbiddenError.
 */
export function actorOf(user: SessionUser): { kind: 'admin' } | { kind: 'driver'; driverId: string } {
  if (user.profile.role === 'admin') return { kind: 'admin' }
  if (user.profile.role === 'driver' && user.driverId) {
    return { kind: 'driver', driverId: user.driverId }
  }
  throw new ForbiddenError()
}

export interface LockedTrip {
  id: string
  driver_id: string
  status: TripStatus
}

/**
 * Carrega (e trava, `FOR UPDATE`) a viagem dentro da transação e confere o acesso.
 * O lock serializa duas mudanças de status simultâneas (dois toques, dois
 * aparelhos): a segunda enxerga o estado já atualizado pela primeira.
 */
export async function lockTripForUser(tx: Tx, user: SessionUser, tripId: string): Promise<LockedTrip> {
  const actor = actorOf(user)

  const [trip] = await tx
    .select({ id: trips.id, driver_id: trips.driver_id, status: trips.status })
    .from(trips)
    .where(and(eq(trips.id, tripId), isNull(trips.deleted_at)))
    .limit(1)
    .for('update')

  if (!trip) throw new NotFoundError('Viagem')
  if (actor.kind === 'driver' && trip.driver_id !== actor.driverId) {
    throw new ForbiddenError('Esta viagem não está atribuída a você.')
  }
  return trip
}
