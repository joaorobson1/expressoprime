'use server'

import { sql } from 'drizzle-orm'
import { z } from 'zod'
import { action } from '@/core/action'
import { db } from '@/db'

export interface SearchResult {
  kind: 'passenger' | 'trip' | 'vehicle' | 'driver' | 'route'
  id: string
  title: string
  subtitle: string | null
}

/**
 * Busca global (⌘K): uma chamada a `public.global_search`, que varre
 * passageiros, viagens, veículos, motoristas e rotas de uma vez.
 *
 * Só administradores: a função não filtra por papel (a RLS que fazia isso não
 * existe mais), então a barreira é o `role` desta action.
 */
export const searchEverything = action({
  role: 'admin',
  schema: z.object({
    term: z.string().trim().min(2).max(100),
    limit: z.number().int().min(1).max(20).default(5),
  }),
  handler: async ({ term, limit }): Promise<SearchResult[]> => {
    const result = await db.execute<Record<string, unknown>>(
      sql`select kind, id, title, subtitle from public.global_search(${term}, ${limit}::int)`,
    )
    return result.rows.map((row) => ({
      kind: row.kind as SearchResult['kind'],
      id: String(row.id),
      title: String(row.title ?? ''),
      subtitle: row.subtitle == null ? null : String(row.subtitle),
    }))
  },
})
