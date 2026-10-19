'use client'

import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef } from 'react'
import { toast } from 'sonner'
import { setBoardingStatus } from '@/features/trips/actions'
import { useOnline } from '@/hooks/use-online'
import { belongsTo, useOfflineQueue, type PendingCheckin } from '@/stores/offline-queue'
import type { BoardingStatus, CheckinMethod } from '@/types/database.types'

/**
 * Respostas do servidor que NÃO são uma recusa de negócio — vale tentar de
 * novo (erro inesperado, banco fora, sessão expirada até o motorista relogar).
 * Qualquer outra mensagem ("Passagem cancelada…", "Viagem lotada…", "não
 * encontrado", "sem permissão") é definitiva.
 */
const TRANSIENT_ERRORS = new Set([
  'Ocorreu um erro inesperado. Tente novamente.',
  'Não foi possível concluir a operação.',
  'Você precisa estar autenticado.',
])
/** Depois disso, até um erro "transitório" vira falha (para não tentar para sempre). */
const MAX_TRANSIENT_ATTEMPTS = 10

const BASE_DELAY_MS = 2_000
const MAX_DELAY_MS = 60_000

const backoffDelay = (failures: number) =>
  failures === 0
    ? 0
    : Math.min(MAX_DELAY_MS, BASE_DELAY_MS * 2 ** (failures - 1)) * (0.8 + Math.random() * 0.4)

type Outcome = { kind: 'sent' } | { kind: 'network' } | { kind: 'retry' } | { kind: 'rejected'; error: string }

/** Envia UM evento. Nunca lança: falha de rede vira `network`. */
async function sendEntry(entry: PendingCheckin): Promise<Outcome> {
  const { resolve, reject } = useOfflineQueue.getState()

  let result: Awaited<ReturnType<typeof setBoardingStatus>>
  try {
    result = await setBoardingStatus({
      trip_passenger_id: entry.tripPassengerId,
      status: entry.status,
      client_event_id: entry.clientEventId,
      method: entry.method,
    })
  } catch {
    // Sem rede (ou rede "conectada" sem dados): a Server Action lança.
    return { kind: 'network' }
  }

  if (result.ok) {
    resolve(entry.tripPassengerId, entry.clientEventId)
    return { kind: 'sent' }
  }

  const transient =
    TRANSIENT_ERRORS.has(result.error) && entry.attempts + 1 < MAX_TRANSIENT_ATTEMPTS
  reject(entry.tripPassengerId, entry.clientEventId, result.error, !transient)
  return transient ? { kind: 'retry' } : { kind: 'rejected', error: result.error }
}

interface FlushSummary {
  sent: number
  rejected: string[]
  /** Parou por falta de rede ou ficou algo para tentar de novo. */
  incomplete: boolean
}

/**
 * Rodadas seguidas que terminaram incompletas — define o backoff. Atualizado
 * ANTES de liberar `syncing`, para o agendador já ler o valor novo.
 */
let consecutiveFailures = 0
const resetBackoff = () => {
  consecutiveFailures = 0
}

/**
 * Reenvia a fila do usuário, em série e do mais antigo para o mais novo.
 *
 * Em série, de propósito: em 3G ruim, 20 requisições de uma vez competiriam e
 * falhariam juntas. Um evento recusado é marcado e PULADO — não trava os
 * outros. Eventos que chegam durante o flush entram na mesma rodada.
 */
async function flushQueue(userId: string): Promise<FlushSummary | null> {
  const state = useOfflineQueue.getState()
  if (!state.hydrated || state.syncing) return null

  state.setSyncing(true)
  const tried = new Set<string>()
  const summary: FlushSummary = { sent: 0, rejected: [], incomplete: false }

  try {
    for (;;) {
      const next = Object.values(useOfflineQueue.getState().pending)
        .filter((e) => !e.failed && belongsTo(e, userId) && !tried.has(e.clientEventId))
        .sort((a, b) => a.createdAt - b.createdAt)[0]
      if (!next) break

      tried.add(next.clientEventId)
      const outcome = await sendEntry(next)

      if (outcome.kind === 'sent') summary.sent++
      else if (outcome.kind === 'rejected') summary.rejected.push(outcome.error)
      else if (outcome.kind === 'retry') summary.incomplete = true
      else {
        // Rede caiu: o resto falharia igual. Fica tudo na fila para o backoff.
        summary.incomplete = true
        break
      }
    }
  } catch {
    summary.incomplete = true
  } finally {
    consecutiveFailures = summary.incomplete ? consecutiveFailures + 1 : 0
    useOfflineQueue.getState().setSyncing(false)
  }

  return summary
}

/**
 * Check-in com fila offline.
 *
 * A tela nunca espera a rede: o toque atualiza o estado local na hora e o envio
 * acontece em segundo plano. Se falhar, o evento fica na fila e é reenviado
 * sozinho — com backoff enquanto houver pendentes (`navigator.onLine` diz
 * "online" num 3G sem dados), ao voltar a conexão e ao reabrir o app.
 *
 * `userId` é o profile logado: só os eventos dele são enviados.
 */
export function useCheckin(userId: string) {
  const router = useRouter()
  const online = useOnline()

  const pending = useOfflineQueue((s) => s.pending)
  const syncing = useOfflineQueue((s) => s.syncing)
  const hydrated = useOfflineQueue((s) => s.hydrated)
  const enqueue = useOfflineQueue((s) => s.enqueue)
  const discard = useOfflineQueue((s) => s.discardFailed)

  /** Já avisamos "sem conexão" desde o último envio bem-sucedido? */
  const warnedOfflineRef = useRef(false)

  const { queued, failed } = useMemo(() => {
    const mine = Object.values(pending).filter((e) => belongsTo(e, userId))
    return { queued: mine.filter((e) => !e.failed), failed: mine.filter((e) => e.failed) }
  }, [pending, userId])

  const run = useCallback(
    async (reason: 'tap' | 'background') => {
      const summary = await flushQueue(userId)
      if (!summary) return

      if (summary.incomplete && reason === 'tap' && !warnedOfflineRef.current) {
        warnedOfflineRef.current = true
        toast.info('Sem conexão. O embarque foi salvo e será enviado depois.')
      }

      if (summary.sent > 0) {
        warnedOfflineRef.current = false
        if (reason === 'background') toast.success(`${summary.sent} embarque(s) sincronizado(s).`)
        router.refresh()
      }

      if (summary.rejected.length === 1) {
        toast.error(`Embarque não registrado: ${summary.rejected[0]}`)
      } else if (summary.rejected.length > 1) {
        toast.error(`${summary.rejected.length} embarques foram recusados pelo servidor.`)
      }
    },
    [userId, router],
  )

  /** Marca o embarque. Devolve imediatamente — o envio é assíncrono. */
  const check = useCallback(
    (tripPassengerId: string, status: BoardingStatus, method: CheckinMethod = 'manual') => {
      enqueue({ tripPassengerId, status, method, userId })
      void run('tap')
    },
    [enqueue, userId, run],
  )

  /** Reenvio manual (botão): zera o backoff e tenta já. */
  const flush = useCallback(async () => {
    resetBackoff()
    await run('background')
  }, [run])

  // Retry automático: enquanto houver pendentes, agenda a próxima rodada com
  // backoff exponencial. Só depois da hidratação — antes dela a fila em
  // memória ainda não tem os eventos da sessão anterior.
  const queuedCount = queued.length
  useEffect(() => {
    if (!hydrated || syncing || queuedCount === 0) return
    const timer = window.setTimeout(() => void run('background'), backoffDelay(consecutiveFailures))
    return () => window.clearTimeout(timer)
  }, [hydrated, syncing, queuedCount, run])

  // A conexão voltou / o app voltou ao primeiro plano: tenta já.
  useEffect(() => {
    const now = () => {
      if (document.visibilityState !== 'visible') return
      resetBackoff()
      void run('background')
    }
    window.addEventListener('online', now)
    document.addEventListener('visibilitychange', now)
    return () => {
      window.removeEventListener('online', now)
      document.removeEventListener('visibilitychange', now)
    }
  }, [run])

  /** Estado a exibir: o local pendente vence o do servidor (ele é mais novo). */
  const statusOf = useCallback(
    (tripPassengerId: string, serverStatus: BoardingStatus): BoardingStatus => {
      const entry = pending[tripPassengerId]
      return entry && !entry.failed && belongsTo(entry, userId) ? entry.status : serverStatus
    },
    [pending, userId],
  )

  const queuedIds = useMemo(() => new Set(queued.map((e) => e.tripPassengerId)), [queued])

  return {
    check,
    flush,
    statusOf,
    online,
    syncing,
    pendingCount: queued.length,
    failedCount: failed.length,
    lastFailure: failed[0]?.lastError ?? null,
    discardFailed: () => discard(userId),
    isPending: (tripPassengerId: string) => queuedIds.has(tripPassengerId),
  }
}
