'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'

/**
 * Recarrega os dados do servidor quando a tabela muda no Postgres.
 *
 * `router.refresh()` re-renderiza os Server Components e traz o payload novo —
 * sem duplicar em estado de cliente aquilo que o servidor já sabe. É assim que o
 * admin vê o embarque acontecer ao vivo enquanto o motorista marca no celular.
 *
 * A RLS continua valendo no canal: o motorista só recebe eventos das viagens dele.
 */
export function useRealtimeRefresh({
  table,
  filter,
  enabled = true,
}: {
  table: 'trip_passengers' | 'trips' | 'notifications'
  /** Filtro do PostgREST, ex.: `trip_id=eq.<uuid>`. */
  filter?: string
  enabled?: boolean
}) {
  // O router do App Router é estável entre renders, então pode entrar nas
  // dependências sem fazer o canal ser derrubado e recriado a cada atualização.
  const router = useRouter()

  useEffect(() => {
    if (!enabled) return

    const supabase = createClient()
    const channel = supabase
      .channel(`realtime:${table}:${filter ?? 'all'}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table, filter },
        () => router.refresh(),
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [table, filter, enabled, router])
}
