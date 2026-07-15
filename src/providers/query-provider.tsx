'use client'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ReactQueryDevtools } from '@tanstack/react-query-devtools'
import { useState, type ReactNode } from 'react'

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // O motorista abre o app na rodoviária, com 3G ruim. Servir do cache
        // primeiro e revalidar em segundo plano é o que faz a tela aparecer.
        staleTime: 30_000,
        gcTime: 10 * 60_000,
        refetchOnWindowFocus: true,
        retry: (failureCount, error) => {
          // Erro de permissão (RLS) não melhora com retry — só gera ruído.
          const code = (error as { code?: string })?.code
          if (code === '42501' || code === 'PGRST301') return false
          return failureCount < 2
        },
      },
      mutations: {
        retry: false,
      },
    },
  })
}

// No servidor, um client por request. No browser, um singleton — recriar a cada
// render descartaria todo o cache.
let browserQueryClient: QueryClient | undefined

function getQueryClient() {
  if (typeof window === 'undefined') return makeQueryClient()
  browserQueryClient ??= makeQueryClient()
  return browserQueryClient
}

export function QueryProvider({ children }: { children: ReactNode }) {
  const [queryClient] = useState(getQueryClient)

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      {process.env.NODE_ENV === 'development' && <ReactQueryDevtools initialIsOpen={false} />}
    </QueryClientProvider>
  )
}
