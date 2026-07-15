import 'server-only'

import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import { env } from '@/env'
import type { Database } from '@/types/database.types'

/**
 * Cliente com service_role — IGNORA A RLS.
 *
 * Use apenas onde não existe usuário autenticado agindo (criação de motorista
 * no Auth, backup). Nunca em código que responde a uma requisição de motorista.
 * O `server-only` acima impede que este módulo entre no bundle do cliente.
 */
export function createAdminClient() {
  return createSupabaseClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { autoRefreshToken: false, persistSession: false } },
  )
}
