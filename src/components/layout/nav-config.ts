import {
  BarChart3,
  Bus,
  LayoutDashboard,
  Map,
  Settings,
  Truck,
  User,
  Users,
  Wallet,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { ROUTES } from '@/core/constants'

export interface NavItem {
  title: string
  href: string
  icon: LucideIcon
}

export interface NavGroup {
  label: string
  items: NavItem[]
}

/** Navegação do administrador. Fonte única — sidebar, busca e breadcrumb leem daqui. */
export const ADMIN_NAV: NavGroup[] = [
  {
    label: 'Operação',
    items: [
      { title: 'Dashboard', href: ROUTES.dashboard, icon: LayoutDashboard },
      { title: 'Viagens', href: ROUTES.trips, icon: Bus },
      { title: 'Passageiros', href: ROUTES.passengers, icon: Users },
    ],
  },
  {
    label: 'Cadastros',
    items: [
      { title: 'Motoristas', href: ROUTES.drivers, icon: User },
      { title: 'Veículos', href: ROUTES.vehicles, icon: Truck },
      { title: 'Rotas', href: ROUTES.routes, icon: Map },
    ],
  },
  {
    label: 'Gestão',
    items: [
      { title: 'Financeiro', href: ROUTES.finance, icon: Wallet },
      { title: 'Relatórios', href: ROUTES.reports, icon: BarChart3 },
      { title: 'Configurações', href: ROUTES.settings, icon: Settings },
    ],
  },
]

/** Barra inferior do motorista — no celular, o polegar não alcança o topo. */
export const DRIVER_NAV: NavItem[] = [
  { title: 'Início', href: ROUTES.driverHome, icon: LayoutDashboard },
  { title: 'Viagens', href: ROUTES.driverTrips, icon: Bus },
  { title: 'Perfil', href: ROUTES.profile, icon: User },
]

export const ALL_ADMIN_ITEMS = ADMIN_NAV.flatMap((g) => g.items)
