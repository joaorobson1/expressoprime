'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { action } from '@/core/action'
import { ROUTES, STORAGE_BUCKETS } from '@/core/constants'
import { AppError } from '@/core/errors'
import { createClient } from '@/lib/supabase/server'

const BUCKETS = [
  STORAGE_BUCKETS.passengerDocs,
  STORAGE_BUCKETS.driverDocs,
  STORAGE_BUCKETS.vehicleDocs,
  STORAGE_BUCKETS.receipts,
] as const

/**
 * URL assinada de curta duração.
 *
 * Documento de passageiro e CNH são dados pessoais: os buckets são privados e
 * o acesso passa por aqui, com a RLS validando quem pede. Um link público
 * ficaria acessível para sempre, a quem o encontrasse.
 */
export const getDocumentUrl = action({
  schema: z.object({
    bucket: z.enum(BUCKETS),
    path: z.string().min(1),
  }),
  handler: async ({ bucket, path }) => {
    const supabase = await createClient()

    const { data, error } = await supabase.storage
      .from(bucket)
      .createSignedUrl(path, 60 * 5) // 5 minutos: tempo de abrir e conferir

    if (error || !data) throw new AppError('Não foi possível abrir o documento.')

    return { url: data.signedUrl }
  },
})

export const attachPassengerDocument = action({
  role: 'admin',
  schema: z.object({
    id: z.uuid(),
    path: z.string().nullable(),
  }),
  handler: async ({ id, path }) => {
    const supabase = await createClient()

    const { error } = await supabase
      .from('passengers')
      .update({ document_file_path: path })
      .eq('id', id)

    if (error) throw error
    revalidatePath(ROUTES.passengers)
  },
})

export const attachDriverCnh = action({
  role: 'admin',
  schema: z.object({
    id: z.uuid(),
    path: z.string().nullable(),
  }),
  handler: async ({ id, path }) => {
    const supabase = await createClient()

    const { error } = await supabase
      .from('drivers')
      .update({ cnh_file_path: path })
      .eq('id', id)

    if (error) throw error
    revalidatePath(ROUTES.drivers)
  },
})

export const addVehicleDocument = action({
  role: 'admin',
  schema: z.object({
    vehicle_id: z.uuid(),
    type: z.string().trim().min(2, 'Informe o tipo do documento.'),
    file_path: z.string().min(1),
    expires_at: z
      .string()
      .trim()
      .transform((v) => (v === '' ? null : v))
      .nullable()
      .default(null),
  }),
  handler: async (input, { user }) => {
    const supabase = await createClient()

    const { error } = await supabase
      .from('vehicle_documents')
      .insert({ ...input, created_by: user.id })

    if (error) throw error
    revalidatePath(ROUTES.vehicles)
  },
})

export const removeVehicleDocument = action({
  role: 'admin',
  schema: z.object({ id: z.uuid() }),
  handler: async ({ id }) => {
    const supabase = await createClient()

    const { data, error } = await supabase
      .from('vehicle_documents')
      .delete()
      .eq('id', id)
      .select('file_path')
      .maybeSingle()

    if (error) throw error

    // Remove o arquivo também: manter o objeto órfão no bucket é vazamento de
    // dado pessoal e conta como armazenamento pago.
    if (data?.file_path) {
      await supabase.storage.from(STORAGE_BUCKETS.vehicleDocs).remove([data.file_path])
    }

    revalidatePath(ROUTES.vehicles)
  },
})
