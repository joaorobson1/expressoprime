import { Logo } from '@/components/brand/logo'
import { InstallPrompt } from '@/components/shared/install-prompt'
import { OfflineBanner } from '@/components/shared/offline-banner'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { NotificationBell } from '@/features/notifications/components/notification-bell'
import { CommandPalette } from '@/features/search/components/command-palette'
import type { Tables } from '@/types/database.types'
import { AppSidebar } from './app-sidebar'
import { DriverBottomNav } from './driver-bottom-nav'
import { ThemeToggle } from './theme-toggle'
import { Topbar } from './topbar'
import { UserMenu } from './user-menu'

/**
 * Os dois shells da aplicação, extraídos dos layouts porque `/perfil` é
 * compartilhado: ele precisa montar o shell do papel de quem está logado.
 */

export function AdminShell({
  profile,
  children,
}: {
  profile: Tables<'profiles'>
  children: React.ReactNode
}) {
  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="min-w-0">
        <Topbar
          profile={profile}
          search={<CommandPalette />}
          notifications={<NotificationBell userId={profile.id} />}
        />
        <div className="flex-1 p-4 md:p-6">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  )
}

export function DriverShell({
  profile,
  children,
}: {
  profile: Tables<'profiles'>
  children: React.ReactNode
}) {
  return (
    <div className="flex min-h-dvh flex-col bg-muted/30">
      <OfflineBanner />

      <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between border-b bg-background/90 px-4 backdrop-blur-sm">
        <Logo size="sm" />
        <div className="flex items-center gap-1">
          {/* O motorista recebe a notificação de viagem atribuída/remarcada —
              mas não tem busca global: ele só enxerga as viagens dele. */}
          <NotificationBell userId={profile.id} />
          <ThemeToggle />
          <UserMenu profile={profile} />
        </div>
      </header>

      <main className="mx-auto w-full max-w-lg flex-1 space-y-4 p-4">
        <InstallPrompt />
        {children}
      </main>

      <DriverBottomNav />
    </div>
  )
}
