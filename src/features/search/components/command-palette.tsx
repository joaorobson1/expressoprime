'use client'

import { useQuery } from '@tanstack/react-query'
import { Bus, Map, Search, Truck, User, Users } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import { ROUTES } from '@/core/constants'
import { ALL_ADMIN_ITEMS } from '@/components/layout/nav-config'
import { useDebounce } from '@/hooks/use-debounce'
import { searchEverything, type SearchResult } from '../actions'

const KIND_META = {
  passenger: { label: 'Passageiros', icon: Users, href: () => ROUTES.passengers },
  trip: { label: 'Viagens', icon: Bus, href: (id: string) => ROUTES.trip(id) },
  vehicle: { label: 'Veículos', icon: Truck, href: () => ROUTES.vehicles },
  driver: { label: 'Motoristas', icon: User, href: () => ROUTES.drivers },
  route: { label: 'Rotas', icon: Map, href: () => ROUTES.routes },
} as const

type Kind = keyof typeof KIND_META

/**
 * Busca global (⌘K / Ctrl+K).
 *
 * Uma única chamada à função `global_search` do Postgres varre passageiros,
 * viagens, veículos, motoristas e rotas de uma vez — com índices trigram, então
 * "jose" encontra "José" e um erro de digitação ainda acha o registro.
 */
export function CommandPalette() {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [term, setTerm] = useState('')
  const debounced = useDebounce(term, 250)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'k' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault()
        setOpen((current) => !current)
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])

  const query = debounced.trim()

  const { data: results = [], isFetching } = useQuery({
    queryKey: ['global-search', query],
    // Menos de 2 letras casaria com meio banco — não vale a ida ao servidor.
    enabled: open && query.length >= 2,
    staleTime: 30_000,
    queryFn: async (): Promise<SearchResult[]> => {
      // Server Action (só admin): o navegador não fala mais com o banco.
      const result = await searchEverything({ term: query, limit: 5 })
      if (!result.ok) throw new Error(result.error)
      return result.data
    },
  })

  const grouped = results.reduce<Record<string, SearchResult[]>>((acc, item) => {
    ;(acc[item.kind] ??= []).push(item)
    return acc
  }, {})

  const navMatches = ALL_ADMIN_ITEMS.filter((item) =>
    item.title.toLowerCase().includes(term.trim().toLowerCase()),
  )

  const go = (href: string) => {
    setOpen(false)
    setTerm('')
    router.push(href)
  }

  return (
    <>
      <Button
        variant="outline"
        onClick={() => setOpen(true)}
        className="h-9 w-full justify-start gap-2 px-3 text-muted-foreground sm:max-w-64"
      >
        <Search className="size-4" aria-hidden />
        <span className="flex-1 text-left text-sm">Buscar…</span>
        <kbd className="hidden rounded border bg-muted px-1.5 py-0.5 text-[10px] font-medium sm:inline-block">
          ⌘K
        </kbd>
      </Button>

      <CommandDialog open={open} onOpenChange={setOpen}>
        {/*
          shouldFilter desligado: quem filtrou foi o Postgres, com índices
          trigram. Deixar o cmdk filtrar por cima descartaria justamente os
          acertos aproximados — "jose" deixaria de encontrar "José".
        */}
        <Command shouldFilter={false}>
          <CommandInput
            placeholder="Buscar passageiro, viagem, placa, motorista…"
            value={term}
            onValueChange={setTerm}
          />

          <CommandList>
            <CommandEmpty>
              {term.trim().length < 2
                ? 'Digite ao menos 2 letras.'
                : isFetching
                  ? 'Buscando…'
                  : 'Nenhum resultado.'}
            </CommandEmpty>

            {Object.entries(grouped).map(([kind, items]) => {
              const meta = KIND_META[kind as Kind]
              if (!meta) return null

              return (
                <CommandGroup key={kind} heading={meta.label}>
                  {items.map((item) => (
                    <CommandItem
                      key={`${kind}-${item.id}`}
                      value={`${kind}-${item.id}`}
                      onSelect={() => go(meta.href(item.id))}
                    >
                      <meta.icon className="size-4 text-muted-foreground" aria-hidden />
                      <div className="min-w-0 flex-1">
                        <p className="truncate">{item.title}</p>
                        {item.subtitle && (
                          <p className="truncate text-xs text-muted-foreground">
                            {item.subtitle}
                          </p>
                        )}
                      </div>
                    </CommandItem>
                  ))}
                </CommandGroup>
              )
            })}

            {/* Navegação: filtrada à mão, já que o cmdk não está filtrando. */}
            <CommandGroup heading="Ir para">
              {navMatches.map((item) => (
                <CommandItem
                  key={item.href}
                  value={item.href}
                  onSelect={() => go(item.href)}
                >
                  <item.icon className="size-4 text-muted-foreground" aria-hidden />
                  {item.title}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  )
}
