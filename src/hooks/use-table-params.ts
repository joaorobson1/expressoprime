'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useCallback, useTransition } from 'react'

/**
 * Estado da tabela na URL.
 *
 * Toda mudança (busca, filtro, ordenação, página) é um `router.replace`, que o
 * Next resolve no servidor e devolve só o payload RSC — sem refetch manual e
 * sem estado duplicado entre cliente e servidor. De quebra, o link filtrado
 * pode ser compartilhado e o botão "voltar" funciona.
 */
export function useTableParams() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [isPending, startTransition] = useTransition()

  const setParams = useCallback(
    (updates: Record<string, string | number | null | undefined>) => {
      const params = new URLSearchParams(searchParams)

      for (const [key, value] of Object.entries(updates)) {
        if (value === null || value === undefined || value === '') {
          params.delete(key)
        } else {
          params.set(key, String(value))
        }
      }

      // Qualquer filtro novo invalida a página atual: filtrar estando na página 5
      // e continuar na 5 mostraria uma tabela vazia.
      if (!('page' in updates)) params.delete('page')

      startTransition(() => {
        router.replace(`${pathname}?${params.toString()}`, { scroll: false })
      })
    },
    [router, pathname, searchParams],
  )

  const get = useCallback((key: string) => searchParams.get(key) ?? '', [searchParams])

  /** asc → desc → sem ordenação. */
  const toggleSort = useCallback(
    (column: string) => {
      const currentSort = searchParams.get('sort')
      const currentDir = searchParams.get('dir')

      if (currentSort !== column) return setParams({ sort: column, dir: 'asc' })
      if (currentDir === 'asc') return setParams({ sort: column, dir: 'desc' })
      return setParams({ sort: null, dir: null })
    },
    [searchParams, setParams],
  )

  return { get, setParams, toggleSort, isPending, searchParams }
}
