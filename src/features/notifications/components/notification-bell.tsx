'use client'

import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Bell, CheckCheck } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useState, useTransition } from 'react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { formatTimeAgo } from '@/lib/formatters'
import { createClient } from '@/lib/supabase/client'
import { cn } from '@/lib/utils'
import { markAllNotificationsRead, markNotificationRead } from '../actions'

/**
 * Sino de notificações.
 *
 * Assina o Realtime da própria caixa: a viagem atribuída pelo admin aparece no
 * celular do motorista sem ele precisar recarregar nada. A RLS garante que o
 * canal só entregue as notificações dele.
 */
export function NotificationBell({ userId }: { userId: string }) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [, startTransition] = useTransition()

  const { data: notifications = [] } = useQuery({
    queryKey: ['notifications', userId],
    queryFn: async () => {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('notifications')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(20)

      if (error) throw error
      return data
    },
    refetchInterval: 60_000,
  })

  useEffect(() => {
    const supabase = createClient()
    const channel = supabase
      .channel(`notifications:${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${userId}`,
        },
        () => queryClient.invalidateQueries({ queryKey: ['notifications', userId] }),
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [userId, queryClient])

  const unread = notifications.filter((n) => !n.read_at)

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ['notifications', userId] })

  return (
    <Popover open={open} onOpenChange={setOpen}>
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
