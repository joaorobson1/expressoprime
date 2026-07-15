/**
 * Rótulos e cores dos enums do banco, num único lugar.
 *
 * Enum novo no Postgres => o TypeScript passa a exigir a entrada aqui
 * (os mapas são `Record<Enum, …>`), então nenhum status escapa sem rótulo.
 */

import type {
  BoardingStatus,
  PaymentMethod,
  TransactionType,
  TripStatus,
  UserRole,
} from '@/types/database.types'

export interface StatusMeta {
  label: string
  /** Classes Tailwind do badge (claro + escuro). */
  className: string
  /** Cor sólida para gráficos e indicadores. */
  color: string
}

export const TRIP_STATUS: Record<TripStatus, StatusMeta> = {
  scheduled: {
    label: 'Agendada',
    className:
      'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700',
    color: 'var(--color-slate-500)',
  },
  boarding: {
    label: 'Embarcando',
    className:
      'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border-amber-200 dark:border-amber-900',
    color: 'var(--color-amber-500)',
  },
  in_progress: {
    label: 'Em andamento',
    className:
      'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 border-blue-200 dark:border-blue-900',
    color: 'var(--color-blue-500)',
  },
  completed: {
    label: 'Finalizada',
    className:
      'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900',
    color: 'var(--color-emerald-500)',
  },
  cancelled: {
    label: 'Cancelada',
    className:
      'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border-rose-200 dark:border-rose-900',
    color: 'var(--color-rose-500)',
  },
}

export const BOARDING_STATUS: Record<BoardingStatus, StatusMeta> = {
  pending: {
    label: 'Não embarcou',
    className:
      'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700',
    color: 'var(--color-slate-400)',
  },
  boarded: {
    label: 'Embarcou',
    className:
      'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900',
    color: 'var(--color-emerald-500)',
  },
  absent: {
    label: 'Ausente',
    className:
      'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border-amber-200 dark:border-amber-900',
    color: 'var(--color-amber-500)',
  },
  cancelled: {
    label: 'Cancelado',
    className:
      'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border-rose-200 dark:border-rose-900',
    color: 'var(--color-rose-500)',
  },
}

export const PAYMENT_METHOD: Record<PaymentMethod, StatusMeta> = {
  pix: {
    label: 'Pix',
    className:
      'bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300 border-teal-200 dark:border-teal-900',
    color: 'var(--color-teal-500)',
  },
  cash: {
    label: 'Dinheiro',
    className:
      'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900',
    color: 'var(--color-emerald-500)',
  },
  card: {
    label: 'Cartão',
    className:
      'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300 border-indigo-200 dark:border-indigo-900',
    color: 'var(--color-indigo-500)',
  },
  pending: {
    label: 'Pendente',
    className:
      'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border-rose-200 dark:border-rose-900',
    color: 'var(--color-rose-500)',
  },
}

export const TRANSACTION_TYPE: Record<TransactionType, StatusMeta> = {
  income: {
    label: 'Entrada',
    className:
      'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900',
    color: 'var(--color-emerald-500)',
  },
  expense: {
    label: 'Saída',
    className:
      'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border-rose-200 dark:border-rose-900',
    color: 'var(--color-rose-500)',
  },
}

export const USER_ROLE: Record<UserRole, { label: string }> = {
  admin: { label: 'Administrador' },
  driver: { label: 'Motorista' },
}

/** Opções prontas para `<Select>` — evita `Object.entries` espalhado na UI. */
export const toOptions = <T extends string>(map: Record<T, { label: string }>) =>
  (Object.entries(map) as [T, { label: string }][]).map(([value, { label }]) => ({
    value,
    label,
  }))

export const TRIP_STATUS_OPTIONS = toOptions(TRIP_STATUS)
export const BOARDING_STATUS_OPTIONS = toOptions(BOARDING_STATUS)
export const PAYMENT_METHOD_OPTIONS = toOptions(PAYMENT_METHOD)
export const TRANSACTION_TYPE_OPTIONS = toOptions(TRANSACTION_TYPE)

/** Status em que a viagem ainda aceita alteração de passageiros. */
export const OPEN_TRIP_STATUSES: TripStatus[] = ['scheduled', 'boarding', 'in_progress']

export const PAGE_SIZE = 20

export const ROUTES = {
  login: '/login',
  dashboard: '/dashboard',
  passengers: '/passageiros',
  drivers: '/motoristas',
  vehicles: '/veiculos',
  routes: '/rotas',
  trips: '/viagens',
  trip: (id: string) => `/viagens/${id}`,
  finance: '/financeiro',
  reports: '/relatorios',
  settings: '/configuracoes',
  profile: '/perfil',
  driverHome: '/motorista',
  driverTrips: '/motorista/viagens',
  driverTrip: (id: string) => `/motorista/viagens/${id}`,
  driverCheckin: (id: string) => `/motorista/viagens/${id}/checkin`,
} as const

export const STORAGE_BUCKETS = {
  passengerDocs: 'passenger-docs',
  driverDocs: 'driver-docs',
  vehicleDocs: 'vehicle-docs',
  receipts: 'receipts',
} as const
