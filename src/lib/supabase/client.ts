import { createBrowserClient } from '@supabase/ssr'
import { env } from '@/env'
import type { Database } from '@/types/database.types'

/**
 * Cliente do browser. Usado por hooks (TanStack Query) e canais Realtime.
 * O `createBrowserClient` do @supabase/ssr já é singleton internamente.
 */
export function createClient() {
  return createBrowserClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  )
}
