'use client'

import { get, set, del } from 'idb-keyval'
import { create } from 'zustand'
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware'
import type { BoardingStatus, CheckinMethod } from '@/types/database.types'

/**
 * FILA DE CHECK-IN OFFLINE.
 *
 * O motorista embarca gente na rodoviária e na beira da estrada — justamente
 * onde não há sinal. Sem isto, o app trava no único momento em que ele importa.
 *
 * Como funciona:
 *  1. Marcar o embarque grava o evento AQUI primeiro (IndexedDB, sobrevive a
 *     fechar o app e a ficar sem bateria) e a tela atualiza na hora.
 *  2. Tenta enviar. Se der certo, o evento sai da fila.
 *  3. Se falhar (sem rede), fica na fila e é reenviado quando a conexão voltar.
 *
 * Cada evento carrega um `client_event_id`. O RPC `set_boarding_status` é
 * idempotente por essa chave: reenviar o mesmo evento não registra o embarque
 * duas vezes. É isso que torna seguro tentar de novo sem pensar.
 *
 * A fila é indexada por passageiro (não uma lista append-only) porque só o
 * ÚLTIMO estado importa: marcar "embarcou" e depois corrigir para "ausente"
 * deve enviar "ausente", não os dois em sequência.
 */

export interface PendingCheckin {
  tripPassengerId: string
  status: BoardingStatus
  method: CheckinMethod
  /** Chave de idempotência — gerada no aparelho, no momento do toque. */
  clientEventId: string
  createdAt: number
}

interface OfflineQueueState {
  pending: Record<string, PendingCheckin>
  /** true enquanto um flush está em andamento (evita envios concorrentes). */
  syncing: boolean

  enqueue: (checkin: Omit<PendingCheckin, 'createdAt' | 'clientEventId'>) => PendingCheckin
  resolve: (tripPassengerId: string, clientEventId: string) => void
  setSyncing: (syncing: boolean) => void
  clear: () => void
}

const idbStorage: StateStorage = {
  getItem: async (name) => (await get(name)) ?? null,
  setItem: async (name, value) => {
    await set(name, value)
  },
  removeItem: async (name) => {
    await del(name)
  },
}

export const useOfflineQueue = create<OfflineQueueState>()(
  persist(
    (setState) => ({
      pending: {},
      syncing: false,

      enqueue: (checkin) => {
        const entry: PendingCheckin = {
          ...checkin,
          clientEventId: crypto.randomUUID(),
          createdAt: Date.now(),
        }

        setState((state) => ({
          pending: { ...state.pending, [checkin.tripPassengerId]: entry },
        }))

        return entry
      },

      resolve: (tripPassengerId, clientEventId) =>
        setState((state) => {
          const current = state.pending[tripPassengerId]

          // O motorista pode ter tocado de novo enquanto o envio estava em voo.
          // Nesse caso o evento na fila é MAIS NOVO — não o descarte.
          if (!current || current.clientEventId !== clientEventId) return state

          const rest = { ...state.pending }
          delete rest[tripPassengerId]
          return { pending: rest }
        }),

      setSyncing: (syncing) => setState({ syncing }),
      clear: () => setState({ pending: {} }),
    }),
    {
      name: 'expressoprime:checkin-queue',
      storage: createJSONStorage(() => idbStorage),
      partialize: (state) => ({ pending: state.pending }) as OfflineQueueState,
    },
  ),
)

/** Quantos embarques ainda não chegaram ao servidor. */
export const usePendingCount = () =>
  useOfflineQueue((state) => Object.keys(state.pending).length)
