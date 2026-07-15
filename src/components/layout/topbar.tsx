import { Separator } from '@/components/ui/separator'
import { SidebarTrigger } from '@/components/ui/sidebar'
import type { Tables } from '@/types/database.types'
import { ThemeToggle } from './theme-toggle'
import { UserMenu } from './user-menu'

/**
 * Topo fixo do admin. A busca global e as notificações entram aqui na Fase 8 —
 * os slots já estão previstos para não reescrever o layout depois.
 */
export function Topbar({
  profile,
  search,
  notifications,
}: {
  profile: Tables<'profiles'>
  search?: React.ReactNode
  notifications?: React.ReactNode
}) {
  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b bg-background/80 px-4 backdrop-blur-sm">
      <SidebarTrigger className="-ml-1" />
      <Separator orientation="vertical" className="mr-1 h-5" />

      <div className="flex-1">{search}</div>

      <div className="flex items-center gap-1">
        {notifications}
        <ThemeToggle />
        <UserMenu profile={profile} />
      </div>
    </header>
  )
}
