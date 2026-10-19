import 'server-only'

import { and, eq, isNull } from 'drizzle-orm'
import { STORAGE_BUCKETS } from '@/core/constants'
import { db } from '@/db'
import { tripPassengers, trips } from '@/db/schema'
import type { SessionUser } from '@/features/auth/queries'

/**
 * Regra ÚNICA de acesso a arquivos (Vercel Blob privado).
 *
 * Caminho: `<pasta-raiz>/<id do dono>/<arquivo>`, ex.:
 *   passenger-docs/<passenger_id>/rg-a1b2.jpg
 *   driver-docs/<driver_id>/cnh-c3d4.pdf
 *
 * Usada tanto para LER (/api/files) quanto para gerar o token de UPLOAD
 * (/api/files/upload): se a regra mudar, muda nos dois lugares ao mesmo tempo.
 *
 *   - admin: tudo.
 *   - motorista: a própria pasta de CNH e os documentos dos passageiros que
 *     estão nas viagens DELE. Nada de financeiro nem de veículos.
 */

export type Bucket = (typeof STORAGE_BUCKETS)[keyof typeof STORAGE_BUCKETS]
const BUCKETS = Object.values(STORAGE_BUCKETS) as Bucket[]

export function parsePath(pathname: string): { bucket: Bucket; ownerId: string } | null {
  // Bloqueia "..", barras duplicadas e afins: o caminho tem de ser canônico.
  if (!/^[a-z-]+\/[0-9a-f-]{36}\/[\w.-]+$/i.test(pathname)) return null
  const [bucket, ownerId] = pathname.split('/') as [string, string]
  if (!BUCKETS.includes(bucket as Bucket)) return null
  return { bucket: bucket as Bucket, ownerId }
}

async function driverHasPassenger(driverId: string, passengerId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: tripPassengers.id })
    .from(tripPassengers)
    .innerJoin(trips, eq(trips.id, tripPassengers.trip_id))
    .where(
      and(
        eq(tripPassengers.passenger_id, passengerId),
        eq(trips.driver_id, driverId),
        isNull(trips.deleted_at),
      ),
    )
    .limit(1)
  return !!row
}

export async function canAccessFile(user: SessionUser, pathname: string): Promise<boolean> {
  const parsed = parsePath(pathname)
  if (!parsed) return false
  if (user.profile.role === 'admin') return true

  if (!user.driverId) return false
  if (parsed.bucket === STORAGE_BUCKETS.driverDocs) return parsed.ownerId === user.driverId
  if (parsed.bucket === STORAGE_BUCKETS.passengerDocs) {
    return driverHasPassenger(user.driverId, parsed.ownerId)
  }
  return false
}

/** Como a UI chega ao arquivo: sempre pela rota autenticada, nunca pelo link do Blob. */
export const fileUrl = (pathname: string) => `/api/files?path=${encodeURIComponent(pathname)}`

export const ALLOWED_CONTENT_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
export const MAX_FILE_BYTES = 10 * 1024 * 1024
