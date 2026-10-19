'use client'

import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Bell, CheckCheck } from 'lucide-react'
import Link from 'next/link'
import { useState, useTransition } from 'react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { formatTimeAgo } from '@/lib/formatters'
import { cn } from '@/lib/utils'
import { listMyNotifications, markAllNotificationsRead, markNotificationRead } from '../actions'

/** Intervalo de consulta com a aba visível (substitui o antigo Realtime). */
const POLL_MS = 30_000

/**
 * Sino de notificações.
 *
 * Consulta a própria caixa por Server Action — o servidor filtra pela sessão,
 * então `userId` aqui só separa o cache entre contas. Atualiza ao abrir o
 * popover e a cada 30s com a aba visível (o React Query pausa o intervalo em
 * segundo plano), e ao voltar para a aba.
 */
export function NotificationBell({ userId }: { userId: string }) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [, startTransition] = useTransition()

  const queryKey = ['notifications', userId]

  const { data: notifications = [], refetch } = useQuery({
    queryKey,
    queryFn: async () => {
      const result = await listMyNotifications()
      if (!result.ok) throw new Error(result.error)
      return result.data
    },
    refetchInterval: POLL_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  })

  const unread = notifications.filter((n) => !n.read_at)

  const invalidate = () => queryClient.invalidateQueries({ queryKey })

  const onOpenChange = (next: boolean) => {
    setOpen(next)
    if (next) void refetch()
  }

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label="Notificações">
          <Bell className="size-4" aria-hidden />
          {unread.length > 0 && (
            <span className="absolute right-1.5 top-1.5 flex size-4 items-center justify-center rounded-full bg-primary text-[9px] font-semibold text-primary-foreground">
              {unread.length > 9 ? '9+' : unread.length}
            </span>
          )}
        </Button>
      </PopoverTrigger>

      <PopoverContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between px-3 py-2.5">
          <p className="text-sm font-medium">Notificações</p>
          {unread.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 text-xs"
              onClick={() =>
                startTransition(async () => {
                  await markAllNotificationsRead()
                  invalidate()
                })
              }
            >
              <CheckCheck className="size-3.5" aria-hidden />
              Marcar todas
            </Button>
          )}
        </div>

        <Separator />

        {notifications.length === 0 ? (
          <p className="px-3 py-8 text-center text-sm text-muted-foreground">
            Nada por aqui.
          </p>
        ) : (
          <ScrollArea className="max-h-80">
            <ul className="divide-y">
              {notifications.map((notification) => {
                const content = (
                  <div
                    className={cn(
                      'space-y-0.5 px-3 py-2.5 transition-colors hover:bg-muted/60',
                      !notification.read_at && 'bg-primary/[0.04]',
                    )}
                  >
                    <div className="flex items-start gap-2">
                      {!notification.read_at && (
                        <span
                          className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary"
                          aria-hidden
                        />
                      )}
                      <p className="flex-1 text-sm font-medium">{notification.title}</p>
                    </div>
                    {notification.body && (
                      <p className="pl-3.5 text-xs text-muted-foreground">
                        {notification.body}
                      </p>
                    )}
                    <p className="pl-3.5 text-xs text-muted-foreground">
                      {formatTimeAgo(notification.created_at)}
                    </p>
                  </div>
                )

                const onClick = () =>
                  startTransition(async () => {
                    setOpen(false)
                    if (!notification.read_at) {
                      await markNotificationRead({ id: notification.id })
                      invalidate()
                    }
                  })

                return (
                  <li key={notification.id}>
                    {notification.link ? (
                      <Link href={notification.link} onClick={onClick} className="block">
                        {content}
                      </Link>
                    ) : (
                      <button type="button" onClick={onClick} className="block w-full text-left">
                        {content}
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
          </ScrollArea>
        )}
      </PopoverContent>
    </Popover>
  )
}
