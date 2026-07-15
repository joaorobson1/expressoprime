'use client'

import { useRouter } from 'next/navigation'
import { useCallback, useEffect } from 'react'
import { toast } from 'sonner'
import { setBoardingStatus } from '@/features/trips/actions'
import { useOnline } from '@/hooks/use-online'
import { useOfflineQueue, type PendingCheckin } from '@/stores/offline-queue'
import type { BoardingStatus, CheckinMethod } from '@/types/database.types'

/**
 * Check-in com fila offline.
 *
 * A tela nunca espera a rede: o toque atualiza o estado local na hora e o envio
 * acontece em segundo plano. Se falhar, o evento fica na fila e é reenviado
 * sozinho quando a conexão voltar.
 */
export function useCheckin() {
  const router = useRouter()
  const online = useOnline()

  const pending = useOfflineQueue((s) => s.pending)
  const enqueue = useOfflineQueue((s) => s.enqueue)
  const resolve = useOfflineQueue((s) => s.resolve)
  const syncing = useOfflineQueue((s) => s.syncing)
  const setSyncing = useOfflineQueue((s) => s.setSyncing)

  const send = useCallback(
    async (entry: PendingCheckin): Promise<boolean> => {
      const result = await setBoardingStatus({
        trip_passenger_id: entry.tripPassengerId,
        status: entry.status,
        client_event_id: entry.clientEventId,
        method: entry.method,
      })

      if (result.ok) {
        resolve(entry.tripPassengerId, entry.clientEventId)
        return true
      }

      return false
    },
    [resolve],
  )

  /** Marca o embarque. Devolve imediatamente — o envio é assíncrono. */
  const check = useCallback(
    (
      tripPassengerId: string,
      status: BoardingStatus,
      method: CheckinMethod = 'manual',
    ) => {
      const entry = enqueue({ tripPassengerId, status, method })

      void send(entry).then((sent) => {
        if (sent) {
          router.refresh()
        } else if (!navigator.onLine) {
          toast.info('Sem conexão. O embarque foi salvo e será enviado depois.')
        } else {
          toast.error('Não foi possível enviar agora. Vamos tentar de novo.')
        }
      })
    },
    [enqueue, send, router],
  )

  /** Reenvia tudo que ficou para trás. */
  const flush = useCallback(async () => {
    const entries = Object.values(useOfflineQueue.getState().pending)
    if (entries.length === 0 || useOfflineQueue.getState().syncing) return

    setSyncing(true)
    let sent = 0

    // Em série, de propósito: o motorista está em 3G ruim e disparar 20
    // requisições de uma vez faria todas competirem e falharem juntas.
    for (const entry of entries) {
      if (await send(entry)) sent++
      else break // rede caiu de novo — o resto continua na fila
    }

    setSyncing(false)

    if (sent > 0) {
      toast.success(`${sent} embarque(s) sincronizado(s).`)
      router.refresh()
    }
  }, [send, setSyncing, router])

  // Sincroniza ao voltar a conexão e ao montar (o app pode ter sido reaberto
  // já online, com eventos da sessão anterior ainda na fila do IndexedDB).
  useEffect(() => {
    if (online) void flush()
  }, [online, flush])

  /** Estado a exibir: o local pendente vence o do servidor (ele é mais novo). */
  const statusOf = useCallback(
    (tripPassengerId: string, serverStatus: BoardingStatus): BoardingStatus =>
      pending[tripPassengerId]?.status ?? serverStatus,
    [pending],
  )

  return {
    check,
    flush,
    statusOf,
    online,
    syncing,
    pendingCount: Object.keys(pending).length,
    isPending: (tripPassengerId: string) => tripPassengerId in pending,
  }
}
