import { Badge } from '@/components/ui/badge'
import {
  BOARDING_STATUS,
  PAYMENT_METHOD,
  TRANSACTION_TYPE,
  TRIP_STATUS,
  type StatusMeta,
} from '@/core/constants'
import { cn } from '@/lib/utils'
import type {
  BoardingStatus,
  PaymentMethod,
  TransactionType,
  TripStatus,
} from '@/types/database.types'

/**
 * Um único badge para todos os enums do sistema.
 *
 * Discriminated union: passar `kind="trip"` só aceita um TripStatus. Não existe
 * a possibilidade de renderizar um status de pagamento numa coluna de viagem.
 */
type BadgeProps =
  | { kind: 'trip'; status: TripStatus }
  | { kind: 'boarding'; status: BoardingStatus }
  | { kind: 'payment'; status: PaymentMethod }
  | { kind: 'transaction'; status: TransactionType }

const MAPS = {
  trip: TRIP_STATUS,
  boarding: BOARDING_STATUS,
  payment: PAYMENT_METHOD,
  transaction: TRANSACTION_TYPE,
} as const

export function StatusBadge(props: BadgeProps & { className?: string }) {
  const { kind, status, className } = props
  const meta = (MAPS[kind] as Record<string, StatusMeta>)[status]

  return (
    <Badge variant="outline" className={cn('font-medium', meta.className, className)}>
      {meta.label}
    </Badge>
  )
}
