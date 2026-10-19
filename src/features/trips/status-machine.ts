import { OPEN_TRIP_STATUSES } from '@/core/constants'
import type { TripStatus } from '@/types/database.types'

/**
 * Máquina de estados da viagem — compartilhada entre servidor (que IMPÕE) e
 * cliente (que só mostra o botão certo).
 *
 * O motorista percorre o ciclo da operação:
 *   scheduled → boarding → in_progress → completed
 * podendo pular o embarque (scheduled → in_progress) e desfazer um "iniciar
 * embarque" por engano (boarding → scheduled).
 *
 * Cancelar, reabrir uma viagem encerrada ou qualquer outro salto é só do admin.
 */
export const DRIVER_TRIP_TRANSITIONS: Record<TripStatus, readonly TripStatus[]> = {
  scheduled: ['boarding', 'in_progress'],
  boarding: ['in_progress', 'scheduled'],
  in_progress: ['completed'],
  completed: [],
  cancelled: [],
}

export function canDriverTransition(from: TripStatus, to: TripStatus): boolean {
  return DRIVER_TRIP_TRANSITIONS[from].includes(to)
}

/** A próxima ação "para frente" do motorista, com o texto do botão. */
export const DRIVER_NEXT_ACTION: Partial<
  Record<TripStatus, { to: TripStatus; label: string; confirm: string }>
> = {
  scheduled: {
    to: 'boarding',
    label: 'Iniciar embarque',
    confirm: 'A viagem passa para "em embarque". Começar o check-in agora?',
  },
  boarding: {
    to: 'in_progress',
    label: 'Partir',
    confirm: 'Confirma a partida? Quem não embarcou continua na lista como pendente.',
  },
  in_progress: {
    to: 'completed',
    label: 'Finalizar viagem',
    confirm: 'Confirma a chegada ao destino? Depois de finalizada, só a administração reabre.',
  },
}

/** Viagem aberta: aceita check-in e venda (agendada, em embarque, em andamento). */
export const isOpenTripStatus = (status: TripStatus) => OPEN_TRIP_STATUSES.includes(status)
