'use client'

import { del, get, set } from 'idb-keyval'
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
 *  3. Falha de rede: fica na fila e é reenviado (com backoff) até passar.
 *  4. Recusa definitiva do servidor (passagem cancelada, sem permissão…): o
 *     evento é marcado como FALHO e não bloqueia os demais. O motorista vê
 *     quantos falharam e pode descartá-los.
 *
 * Cada evento carrega um `client_event_id`. `set_boarding_status` é idempotente
 * por essa chave: reenviar o mesmo evento não registra o embarque duas vezes.
 *
 * Cada evento também guarda o PROFILE de quem tocou: num celular compartilhado,
 * o evento de um motorista nunca é enviado com a sessão de outro.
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
  /** Profile de quem marcou. `null` só em eventos gravados antes desta versão. */
  userId: string | null
  /** Tentativas que chegaram ao servidor e não foram aceitas. */
  attempts: number
  lastError: string | null
  /** Recusado de vez pelo servidor: não é mais reenviado. */
  failed: boolean
}

interface OfflineQueueState {
  pending: Record<string, PendingCheckin>
  /** true enquanto um flush está em andamento (evita envios concorrentes). */
  syncing: boolean
  /** A fila do IndexedDB já foi carregada (a hidratação é assíncrona). */
  hydrated: boolean

  enqueue: (
    checkin: Pick<PendingCheckin, 'tripPassengerId' | 'status' | 'method' | 'userId'>,
  ) => PendingCheckin
  resolve: (tripPassengerId: string, clientEventId: string) => void
  /** Registra uma tentativa recusada; `permanent` tira o evento do reenvio. */
  reject: (tripPassengerId: string, clientEventId: string, error: string, permanent: boolean) => void
  /** Descarta os eventos falhos do usuário. */
  discardFailed: (userId: string) => void
  setSyncing: (syncing: boolean) => void
  clear: () => void
}

/** Eventos que pertencem a este usuário (os legados, sem dono, vão com quem estiver logado). */
export const belongsTo = (entry: PendingCheckin, userId: string) =>
  entry.userId === null || entry.userId === userId

const hasIdb = () => typeof indexedDB !== 'undefined'

const idbStorage: StateStorage = {
  getItem: async (name) => (hasIdb() ? ((await get<string>(name)) ?? null) : null),
  setItem: async (name, value) => {
    if (hasIdb()) await set(name, value)
  },
  removeItem: async (name) => {
    if (hasIdb()) await del(name)
  },
}

type Persisted = Pick<OfflineQueueState, 'pending'>

/** Normaliza eventos gravados por versões anteriores (sem userId/attempts…). */
function normalize(pending: Record<string, Partial<PendingCheckin>> | undefined) {
  const out: Record<string, PendingCheckin> = {}
  for (const [key, e] of Object.entries(pending ?? {})) {
    if (!e?.tripPassengerId || !e.clientEventId || !e.status) continue
    out[key] = {
      tripPassengerId: e.tripPassengerId,
      status: e.status,
      method: e.method ?? 'manual',
      clientEventId: e.clientEventId,
      createdAt: e.createdAt ?? Date.now(),
      userId: e.userId ?? null,
      attempts: e.attempts ?? 0,
      lastError: e.lastError ?? null,
      failed: e.failed ?? false,
    }
  }
  return out
}

export const useOfflineQueue = create<OfflineQueueState>()(
  persist(
    (setState) => ({
      pending: {},
      syncing: false,
      hydrated: false,

      enqueue: (checkin) => {
        const entry: PendingCheckin = {
          ...checkin,
          clientEventId: crypto.randomUUID(),
          createdAt: Date.now(),
          attempts: 0,
          lastError: null,
          failed: false,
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

      reject: (tripPassengerId, clientEventId, error, permanent) =>
        setState((state) => {
          const current = state.pending[tripPassengerId]
          if (!current || current.clientEventId !== clientEventId) return state
          return {
            pending: {
              ...state.pending,
              [tripPassengerId]: {
                ...current,
                attempts: current.attempts + 1,
                lastError: error,
                failed: permanent,
              },
            },
          }
        }),

      discardFailed: (userId) =>
        setState((state) => ({
          pending: Object.fromEntries(
            Object.entries(state.pending).filter(([, e]) => !(e.failed && belongsTo(e, userId))),
          ),
        })),

      setSyncing: (syncing) => setState({ syncing }),
      clear: () => setState({ pending: {} }),
    }),
    {
      name: 'expressoprime:checkin-queue',
      version: 1,
      storage: createJSONStorage(() => idbStorage),
      partialize: (state): Persisted => ({ pending: state.pending }),
      migrate: (persisted) => ({
        pending: normalize((persisted as Partial<Persisted> | undefined)?.pending),
      }),
      // A hidratação do IndexedDB é assíncrona: um toque feito antes dela já
      // está no estado em memória. MESCLA em vez de sobrescrever — e, no mesmo
      // passageiro, vence o evento mais novo.
      merge: (persisted, current) => {
        const stored = normalize((persisted as Partial<Persisted> | undefined)?.pending)
        const pending = { ...stored }
        for (const [key, entry] of Object.entries(current.pending)) {
          const old = pending[key]
          if (!old || entry.createdAt >= old.createdAt) pending[key] = entry
        }
        return { ...current, pending }
      },
      onRehydrateStorage: () => () => {
        useOfflineQueue.setState({ hydrated: true })
      },
    },
  ),
)

/**
 * Quantos embarques ainda não chegaram ao servidor (sem contar os falhos).
 * Com `userId`, só os desse usuário.
 */
export const usePendingCount = (userId?: string) =>
  useOfflineQueue(
    (state) =>
      Object.values(state.pending).filter((e) => !e.failed && (!userId || belongsTo(e, userId)))
        .length,
  )
