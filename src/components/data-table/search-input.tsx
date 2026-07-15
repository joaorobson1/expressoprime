'use client'

import { Loader2, Search, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Input } from '@/components/ui/input'
import { useTableParams } from '@/hooks/use-table-params'
import { useDebounce } from '@/hooks/use-debounce'

/**
 * Busca da tabela, com debounce.
 *
 * Sem o debounce, cada tecla dispararia uma consulta ao Postgres — 12 queries
 * para digitar "Maria Silva".
 */
export function SearchInput({ placeholder = 'Buscar…' }: { placeholder?: string }) {
  const { get, setParams, isPending } = useTableParams()
  const [value, setValue] = useState(get('q'))
  const debounced = useDebounce(value, 350)

  // Só escreve na URL quando o texto "assenta" e realmente mudou — senão
  // o replace() dispararia a cada render e mataria o histórico.
  useEffect(() => {
    if (debounced !== get('q')) setParams({ q: debounced || null })
  }, [debounced, get, setParams])

  return (
    <div className="relative w-full sm:max-w-xs">
      <Search
        className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden
      />
      <Input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder}
        className="px-9"
        aria-label={placeholder}
      />
      {isPending ? (
        <Loader2
          className="absolute right-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-muted-foreground"
          aria-hidden
        />
      ) : (
        value && (
          <button
            type="button"
            onClick={() => setValue('')}
            className="absolute right-2 top-1/2 flex size-6 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            aria-label="Limpar busca"
          >
            <X className="size-3.5" aria-hidden />
          </button>
        )
      )}
    </div>
  )
}
