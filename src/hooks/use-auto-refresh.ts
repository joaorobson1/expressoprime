'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'

/**
 * Recarrega os dados do servidor de tempos em tempos — é assim que o admin vê o
 * embarque acontecer enquanto o motorista marca no celular.
 *
 * `router.refresh()` re-renderiza os Server Components e traz o payload novo,
 * sem duplicar em estado de cliente aquilo que o servidor já sabe.
 *
 * Só consulta com a aba VISÍVEL e com rede: um celular no bolso não gasta
 * bateria nem dados. Ao voltar para a aba, atualiza na hora.
 */
export function useAutoRefresh({
  enabled = true,
  intervalMs = 10_000,
}: { enabled?: boolean; intervalMs?: number } = {}) {
  const router = useRouter()

  useEffect(() => {
    if (!enabled) return

    const refresh = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) router.refresh()
    }

    const timer = window.setInterval(refresh, intervalMs)
    document.addEventListener('visibilitychange', refresh)

    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [enabled, intervalMs, router])
}
