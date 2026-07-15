'use client'

import type { ReactNode } from 'react'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { QueryProvider } from './query-provider'
import { ThemeProvider } from './theme-provider'

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <QueryProvider>
        {/*
          O SidebarProvider do shadcn não embrulha mais em TooltipProvider, e o
          SidebarMenuButton usa tooltip quando a sidebar está recolhida. Provendo
          na raiz, qualquer tooltip do app funciona sem provider local.
        */}
        <TooltipProvider delayDuration={300}>
          {children}
          <Toaster richColors position="top-center" closeButton />
        </TooltipProvider>
      </QueryProvider>
    </ThemeProvider>
  )
}
