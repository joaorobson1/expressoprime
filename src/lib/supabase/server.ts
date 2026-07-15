import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { cache } from 'react'
import { env } from '@/env'
import type { Database } from '@/types/database.types'

/**
 * Cliente de servidor (Server Components, Server Actions, Route Handlers).
 *
 * `cache()` garante um único cliente por request — sem isso, cada chamada
 * recriaria o cliente e refaria o parse dos cookies de sessão.
 */
export const createClient = cache(async () => {
  const cookieStore = await cookies()

  return createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet) {
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options)
            }
          } catch {
            // Server Components não podem escrever cookies. O refresh da sessão
            // acontece no middleware, então ignorar aqui é seguro.
          }
        },
      },
    },
  )
})
