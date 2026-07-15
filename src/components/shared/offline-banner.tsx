'use client'

import { CloudOff } from 'lucide-react'
import { useOnline } from '@/hooks/use-online'
import { usePendingCount } from '@/stores/offline-queue'

/**
 * Faixa de "sem conexão".
 *
 * Deliberadamente discreta e NÃO bloqueante: o motorista continua marcando
 * embarque offline. Um modal de erro aqui seria o pior desfecho possível —
 * pararia justamente o trabalho que o app foi feito para não interromper.
 */
export function OfflineBanner() {
  const online = useOnline()
  const pending = usePendingCount()

  if (online) return null

  return (
    <div
      role="status"
      className="flex items-center justify-center gap-2 bg-amber-500 px-4 py-1.5 text-xs font-medium text-amber-950"
    >
      <CloudOff className="size-3.5" aria-hidden />
      Sem conexão
      {pending > 0 && ` · ${pending} embarque(s) aguardando envio`}
    </div>
  )
}
