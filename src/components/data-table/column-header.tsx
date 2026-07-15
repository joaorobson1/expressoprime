'use client'

import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useTableParams } from '@/hooks/use-table-params'

/**
 * Cabeçalho ordenável. A ordenação acontece no banco (PostgREST `order()`),
 * não no cliente — ordenar 20 linhas da página atual daria a impressão errada
 * de estar ordenando a tabela inteira.
 */
export function ColumnHeader({
  column,
  children,
  className,
  align = 'left',
}: {
  /** Nome da coluna no banco. Precisa estar em `allowedSorts` da query. */
  column: string
  children: React.ReactNode
  className?: string
  align?: 'left' | 'right'
}) {
  const { get, toggleSort } = useTableParams()

  const active = get('sort') === column
  const dir = get('dir')

  const Icon = !active ? ChevronsUpDown : dir === 'asc' ? ArrowUp : ArrowDown

  return (
    <button
      type="button"
      onClick={() => toggleSort(column)}
      className={cn(
        'group -mx-2 inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-left transition-colors hover:bg-muted',
        align === 'right' && 'flex-row-reverse',
        className,
      )}
    >
      {children}
      <Icon
        className={cn(
          'size-3.5 shrink-0 transition-opacity',
          active ? 'opacity-100' : 'opacity-0 group-hover:opacity-50',
        )}
        aria-hidden
      />
    </button>
  )
}
