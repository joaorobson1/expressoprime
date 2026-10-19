'use server'

import { del } from '@vercel/blob'
import { eq } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { action } from '@/core/action'
import { ROUTES, STORAGE_BUCKETS } from '@/core/constants'
import { AppError, NotFoundError } from '@/core/errors'
import { withUser } from '@/db'
import { drivers, passengers, vehicleDocuments } from '@/db/schema'
import { parsePath } from '@/lib/storage/access'

/** O caminho tem de ser da pasta certa: `<bucket>/<id do dono>/…`. */
const pathIn = (bucket: string, ownerKey: string) =>
  z
    .string()
    .nullable()
    .refine(
      (p) => p === null || parsePath(p)?.bucket === bucket,
      'Caminho de arquivo inválido.',
    )
    .describe(ownerKey)

/** Remove o arquivo antigo: manter o objeto órfão é vazamento de dado pessoal e custo. */
async function deleteBlob(pathname: string | null | undefined) {
  if (!pathname) return
  try {
    await del(pathname)
  } catch (error) {
    console.error('[storage] falha ao remover', pathname, error)
  }
}

export const attachPassengerDocument = action({
  role: 'admin',
  schema: z.object({ id: z.uuid(), path: pathIn(STORAGE_BUCKETS.passengerDocs, 'passenger') }),
  handler: async ({ id, path }, { user }) => {
    if (path && parsePath(path)?.ownerId !== id) throw new AppError('Arquivo de outro passageiro.')

    const previous = await withUser(user.id, async (tx) => {
      const [old] = await tx
        .select({ path: passengers.document_file_path })
        .from(passengers)
        .where(eq(passengers.id, id))
      if (!old) throw new NotFoundError('Passageiro')
      await tx.update(passengers).set({ document_file_path: path }).where(eq(passengers.id, id))
      return old.path
    })

    if (previous && previous !== path) await deleteBlob(previous)
    revalidatePath(ROUTES.passengers)
  },
})

export const attachDriverCnh = action({
  role: 'admin',
  schema: z.object({ id: z.uuid(), path: pathIn(STORAGE_BUCKETS.driverDocs, 'driver') }),
  handler: async ({ id, path }, { user }) => {
    if (path && parsePath(path)?.ownerId !== id) throw new AppError('Arquivo de outro motorista.')

    const previous = await withUser(user.id, async (tx) => {
      const [old] = await tx
        .select({ path: drivers.cnh_file_path })
        .from(drivers)
        .where(eq(drivers.id, id))
      if (!old) throw new NotFoundError('Motorista')
      await tx.update(drivers).set({ cnh_file_path: path }).where(eq(drivers.id, id))
      return old.path
    })

    if (previous && previous !== path) await deleteBlob(previous)
    revalidatePath(ROUTES.drivers)
  },
})

export const addVehicleDocument = action({
  role: 'admin',
  schema: z.object({
    vehicle_id: z.uuid(),
    type: z.string().trim().min(2, 'Informe o tipo do documento.'),
    file_path: z
      .string()
      .min(1)
      .refine((p) => parsePath(p)?.bucket === STORAGE_BUCKETS.vehicleDocs, 'Caminho inválido.'),
    expires_at: z
      .string()
      .trim()
      .transform((v) => (v === '' ? null : v))
      .nullable()
      .default(null),
  }),
  handler: async (input, { user }) => {
    if (parsePath(input.file_path)?.ownerId !== input.vehicle_id) {
      throw new AppError('Arquivo de outro veículo.')
    }
    await withUser(user.id, (tx) => tx.insert(vehicleDocuments).values(input))
    revalidatePath(ROUTES.vehicles)
  },
})

export const removeVehicleDocument = action({
  role: 'admin',
  schema: z.object({ id: z.uuid() }),
  handler: async ({ id }, { user }) => {
    const [removed] = await withUser(user.id, (tx) =>
      tx
        .delete(vehicleDocuments)
        .where(eq(vehicleDocuments.id, id))
        .returning({ file_path: vehicleDocuments.file_path }),
    )
    if (!removed) throw new NotFoundError('Documento')

    await deleteBlob(removed.file_path)
    revalidatePath(ROUTES.vehicles)
  },
})
