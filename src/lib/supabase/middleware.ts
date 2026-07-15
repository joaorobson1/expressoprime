import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { env } from '@/env'
import type { Database } from '@/types/database.types'

/**
 * Renova a sessão e devolve o usuário + a response com os cookies atualizados.
 *
 * A response precisa ser propagada: se o middleware criar uma NextResponse nova
 * depois disto, os cookies renovados se perdem e o usuário é deslogado de forma
 * aparentemente aleatória.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request })

  const supabase = createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value)
          }
          response = NextResponse.next({ request })
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options)
          }
        },
      },
    },
  )

  // getUser() valida o JWT no servidor Supabase. getSession() apenas lê o
  // cookie — que o cliente poderia forjar. Nunca troque um pelo outro aqui.
  const {
    data: { user },
  } = await supabase.auth.getUser()

  return { response, supabase, user }
}
