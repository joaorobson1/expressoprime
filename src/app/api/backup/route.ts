import { createHash, timingSafeEqual } from 'node:crypto'
import { put } from '@vercel/blob'
import type { PgTable } from 'drizzle-orm/pg-core'
import { NextResponse, type NextRequest } from 'next/server'
import { db } from '@/db'
import {
  activityLogs,
  categories,
  checkins,
  drivers,
  notifications,
  passengers,
  profiles,
  routes,
  transactions,
  tripPassengers,
  trips,
  vehicleDocuments,
  vehicles,
} from '@/db/schema'
import { env } from '@/env'

/**
 * Backup lógico noturno (Vercel Cron → 04:00).
 *
 * Exporta cada tabela para um JSON no Vercel Blob PRIVADO (`backups/`). É
 * complementar ao backup do Neon (restauração por ponto no tempo / branches),
 * não substituto: aquele restaura o banco inteiro; este permite abrir o arquivo,
 * conferir um registro e restaurar UMA tabela sem derrubar o resto.
 *
 * Não há usuário logado numa execução de cron — por isso a rota é protegida
 * por segredo compartilhado (CRON_SECRET), que a Vercel envia no Authorization.
 */

// Ordem de restauração: pais antes dos filhos (respeita as FKs).
const TABLES: Record<string, PgTable> = {
  profiles,
  drivers,
  vehicles,
  vehicle_documents: vehicleDocuments,
  routes,
  passengers,
  trips,
  trip_passengers: tripPassengers,
  checkins,
  categories,
  transactions,
  notifications,
  activity_logs: activityLogs,
}

export const maxDuration = 60

/** Comparação em tempo constante (o hash iguala os tamanhos exigidos por timingSafeEqual). */
function safeEqual(a: string, b: string): boolean {
  const ha = createHash('sha256').update(a).digest()
  const hb = createHash('sha256').update(b).digest()
  return timingSafeEqual(ha, hb)
}

export async function GET(request: NextRequest) {
  const secret = env.CRON_SECRET

  // Sem segredo configurado a rota fica FECHADA. O contrário — abrir por padrão —
  // exporia todo o banco a quem descobrisse a URL.
  if (!secret) {
    return NextResponse.json({ error: 'Backup não configurado.' }, { status: 503 })
  }

  const authorization = request.headers.get('authorization') ?? ''
  if (!safeEqual(authorization, `Bearer ${secret}`)) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  }

  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
  const pathname = `backups/${stamp}.json`

  const snapshot: Record<string, unknown[]> = {}
  const counts: Record<string, number> = {}

  try {
    for (const [name, table] of Object.entries(TABLES)) {
      const rows = await db.select().from(table)
      snapshot[name] = rows
      counts[name] = rows.length
    }

    const body = JSON.stringify({ generatedAt: new Date().toISOString(), counts, data: snapshot })

    const blob = await put(pathname, body, {
      access: 'private',
      contentType: 'application/json',
      addRandomSuffix: false,
      allowOverwrite: false,
    })

    return NextResponse.json({ ok: true, file: blob.pathname, counts })
  } catch (error) {
    console.error('[backup]', error)
    return NextResponse.json({ error: 'Falha ao gerar o backup.' }, { status: 500 })
  }
}
