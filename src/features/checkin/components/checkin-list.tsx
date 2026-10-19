'use client'

import { AlertTriangle, Check, CloudOff, Loader2, MessageCircle, RefreshCw, UserX, X } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { BOARDING_STATUS } from '@/core/constants'
import type { TripPassenger } from '@/features/trips/queries'
import { useAutoRefresh } from '@/hooks/use-auto-refresh'
import { formatCurrency, formatPhone, whatsappLink } from '@/lib/formatters'
import { cn } from '@/lib/utils'
import type { BoardingStatus } from '@/types/database.types'
import { useCheckin } from '../use-checkin'

/**
 * Tela de check-in.
 *
 * Desenhada para ser usada EM PÉ, com uma mão, no embarque: a linha inteira é o
 * alvo de toque (não uma caixinha), os alvos têm 56px de altura e o contador
 * fica fixo no topo, sempre visível.
 */
export function CheckinList({
  userId,
  passengers,
  seatsTotal,
}: {
  /** Profile logado: cada evento da fila offline carrega o dono. */
  userId: string
  passengers: TripPassenger[]
  seatsTotal: number
}) {
  const {
    check,
    flush,
    statusOf,
    online,
    syncing,
    pendingCount,
    failedCount,
    lastFailure,
    discardFailed,
    isPending,
  } = useCheckin(userId)
  const [selected, setSelected] = useState<TripPassenger | null>(null)

  // Enquanto houver embarque na fila local, NÃO recarregamos: o servidor ainda
  // não sabe do último toque e a tela "voltaria atrás".
  useAutoRefresh({ enabled: pendingCount === 0 })

  const active = passengers.filter((p) => statusOf(p.id, p.boarding_status) !== 'cancelled')
  const boarded = active.filter((p) => statusOf(p.id, p.boarding_status) === 'boarded').length
  const progress = active.length > 0 ? (boarded / active.length) * 100 : 0

  return (
    <div className="space-y-3">
      {/* Contador — fixo no topo, é a informação que o motorista mais olha. */}
      <div className="sticky top-14 z-20 -mx-4 space-y-2 border-b bg-background/95 px-4 py-3 backdrop-blur-sm">
        <div className="flex items-end justify-between">
          <div>
            <p className="tabular text-2xl font-semibold tracking-tight">
              {boarded}{' '}
              <span className="text-lg font-normal text-muted-foreground">
                / {active.length}
              </span>
            </p>
            <p className="text-xs text-muted-foreground">
              passageiros embarcados · {seatsTotal} lugares
            </p>
          </div>

          <SyncIndicator
            online={online}
            syncing={syncing}
            pendingCount={pendingCount}
            onRetry={() => void flush()}
          />
        </div>

        <Progress value={progress} className="h-2" />

        {failedCount > 0 && (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs"
          >
            <span className="flex min-w-0 items-center gap-1.5 text-destructive">
              <AlertTriangle className="size-3.5 shrink-0" aria-hidden />
              <span className="truncate">
                {failedCount === 1
                  ? `1 embarque não foi aceito${lastFailure ? `: ${lastFailure}` : '.'}`
                  : `${failedCount} embarques não foram aceitos.`}
              </span>
            </span>
            <Button variant="ghost" size="sm" className="h-7 shrink-0 text-xs" onClick={discardFailed}>
              Descartar
            </Button>
          </div>
        )}
      </div>

      <ul className="space-y-2">
        {active.map((passenger) => {
          const status = statusOf(passenger.id, passenger.boarding_status)

          return (
            <PassengerRow
              key={passenger.id}
              passenger={passenger}
              status={status}
              queued={isPending(passenger.id)}
              onToggle={() =>
                check(passenger.id, status === 'boarded' ? 'pending' : 'boarded')
              }
              onOpenDetails={() => setSelected(passenger)}
            />
          )
        })}
      </ul>

      <PassengerSheet
        passenger={selected}
        status={selected ? statusOf(selected.id, selected.boarding_status) : 'pending'}
        onOpenChange={(open) => !open && setSelected(null)}
        onSetStatus={(status) => {
          if (selected) check(selected.id, status)
          setSelected(null)
        }}
      />
    </div>
  )
}

/* -------------------------------------------------------------------------- */

function PassengerRow({
  passenger,
  status,
  queued,
  onToggle,
  onOpenDetails,
}: {
  passenger: TripPassenger
  status: BoardingStatus
  queued: boolean
  onToggle: () => void
  onOpenDetails: () => void
}) {
  const boarded = status === 'boarded'
  const absent = status === 'absent'

  return (
    <li>
      <div
        className={cn(
          'flex items-center gap-3 rounded-xl border p-3 transition-colors',
          boarded && 'border-emerald-300 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/40',
          absent && 'border-amber-300 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/40',
        )}
      >
        {/* Alvo de toque grande: o dedo acerta mesmo com o ônibus em movimento. */}
        <button
          type="button"
          onClick={onToggle}
          aria-label={boarded ? `Desmarcar ${passenger.full_name}` : `Embarcar ${passenger.full_name}`}
          aria-pressed={boarded}
          className={cn(
            'flex size-12 shrink-0 items-center justify-center rounded-lg border-2 transition-colors',
            boarded
              ? 'border-emerald-600 bg-emerald-600 text-white'
              : absent
                ? 'border-amber-500 bg-amber-500 text-white'
                : 'border-muted-foreground/30 bg-background',
          )}
        >
          {boarded ? (
            <Check className="size-6" strokeWidth={3} aria-hidden />
          ) : absent ? (
            <UserX className="size-5" aria-hidden />
          ) : null}
        </button>

        <button
          type="button"
          onClick={onOpenDetails}
          className="min-w-0 flex-1 text-left"
        >
          <p className="truncate font-medium">{passenger.full_name}</p>
          <p className="tabular truncate text-sm text-muted-foreground">
            {passenger.city} · {formatPhone(passenger.phone)}
          </p>
        </button>

        <div className="shrink-0 text-right">
          <p className="tabular text-sm font-medium">{formatCurrency(passenger.price)}</p>
          <p className="text-xs text-muted-foreground">
            {queued ? 'enviando…' : BOARDING_STATUS[status].label}
          </p>
        </div>
      </div>
    </li>
  )
}

/* -------------------------------------------------------------------------- */

function PassengerSheet({
  passenger,
  status,
  onOpenChange,
  onSetStatus,
}: {
  passenger: TripPassenger | null
  status: BoardingStatus
  onOpenChange: (open: boolean) => void
  onSetStatus: (status: BoardingStatus) => void
}) {
  return (
    <Sheet open={Boolean(passenger)} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="pb-safe">
        {passenger && (
          <>
            <SheetHeader>
              <SheetTitle>{passenger.full_name}</SheetTitle>
              <SheetDescription>
                {passenger.city} · {formatCurrency(passenger.price)} ·{' '}
                {passenger.payment_method === 'pending' ? 'a receber' : 'pago'}
              </SheetDescription>
            </SheetHeader>

            <div className="space-y-2 px-4 pb-4">
              {passenger.pickup_point && (
                <p className="text-sm">
                  <span className="text-muted-foreground">Embarque em:</span>{' '}
                  <span className="font-medium">{passenger.pickup_point}</span>
                </p>
              )}
              {passenger.notes && (
                <p className="text-sm text-muted-foreground">{passenger.notes}</p>
              )}

              <div className="grid gap-2 pt-2">
                <Button
                  size="lg"
                  variant={status === 'boarded' ? 'default' : 'outline'}
                  onClick={() => onSetStatus('boarded')}
                >
                  <Check className="size-4" aria-hidden />
                  Embarcou
                </Button>

                <Button
                  size="lg"
                  variant={status === 'absent' ? 'default' : 'outline'}
                  onClick={() => onSetStatus('absent')}
                >
                  <UserX className="size-4" aria-hidden />
                  Não compareceu
                </Button>

                <Button
                  size="lg"
                  variant={status === 'pending' ? 'default' : 'outline'}
                  onClick={() => onSetStatus('pending')}
                >
                  <X className="size-4" aria-hidden />
                  Limpar marcação
                </Button>

                <Button size="lg" variant="ghost" asChild>
                  <a href={whatsappLink(passenger.phone)} target="_blank" rel="noreferrer">
                    <MessageCircle className="size-4" aria-hidden />
                    Chamar no WhatsApp
                  </a>
                </Button>
              </div>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}

/* -------------------------------------------------------------------------- */

function SyncIndicator({
  online,
  syncing,
  pendingCount,
  onRetry,
}: {
  online: boolean
  syncing: boolean
  pendingCount: number
  onRetry: () => void
}) {
  if (pendingCount === 0 && online) return null

  if (syncing) {
    return (
      <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <Loader2 className="size-3.5 animate-spin" aria-hidden />
        Sincronizando…
      </span>
    )
  }

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={onRetry}
      disabled={!online}
      className={cn(
        'h-8 gap-1.5 text-xs',
        !online && 'border-amber-300 text-amber-700 dark:border-amber-900 dark:text-amber-400',
      )}
    >
      {online ? (
        <RefreshCw className="size-3.5" aria-hidden />
      ) : (
        <CloudOff className="size-3.5" aria-hidden />
      )}
      {pendingCount > 0
        ? `${pendingCount} a enviar`
        : 'Sem conexão'}
    </Button>
  )
}
