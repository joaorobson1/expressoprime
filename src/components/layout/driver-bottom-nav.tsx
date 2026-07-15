'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'
import { DRIVER_NAV } from './nav-config'

/**
 * Navegação do motorista: barra inferior, no alcance do polegar.
 * Ele opera o app em pé, segurando o celular com uma mão, no embarque.
 */
export function DriverBottomNav() {
  const pathname = usePathname()

  return (
    <nav className="sticky bottom-0 z-30 border-t bg-background/95 pb-safe backdrop-blur-sm">
      <ul className="mx-auto flex max-w-lg">
        {DRIVER_NAV.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`)

          return (
            <li key={item.href} className="flex-1">
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  // min-h-14: alvo de toque confortável mesmo com o celular tremendo.
                  'flex min-h-14 flex-col items-center justify-center gap-1 text-xs font-medium transition-colors',
                  active ? 'text-primary' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <item.icon className="size-5" aria-hidden />
                {item.title}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
