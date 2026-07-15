'use server'

import { z } from 'zod'
import { action } from '@/core/action'
import { NotFoundError } from '@/core/errors'
import { createClient } from '@/lib/supabase/server'

/**
 * Resolve o código curto da viagem (EP-XXXXX) lido do QR Code.
 *
 * O QR guarda o CÓDIGO, não uma URL. Assim ele continua válido se o domínio
 * mudar — e o mesmo QR impresso no manifesto serve para o ano inteiro.
 *
 * A RLS faz o resto: se o código for de uma viagem de outro motorista, a
 * consulta não retorna nada, e ele recebe "viagem não encontrada".
 */
export const resolveTripByCode = action({
  schema: z.object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      // Aceita tanto "EP-4F7K2" quanto "4F7K2" digitado à mão.
      .transform((value) => (value.startsWith('EP-') ? value : `EP-${value}`)),
  }),
  handler: async ({ code }) => {
    const supabase = await createClient()

    const { data, error } = await supabase
      .from('trips')
      .select('id')
      .eq('code', code)
      .is('deleted_at', null)
      .maybeSingle()

    if (error) throw error
    if (!data) throw new NotFoundError('Viagem')

    return { id: data.id }
  },
})
