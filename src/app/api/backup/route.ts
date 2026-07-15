import { NextResponse, type NextRequest } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'

/**
 * Backup lógico noturno (Vercel Cron → 04:00).
 *
 * Exporta cada tabela para um JSON no bucket privado `backups`. É complementar
 * ao backup físico do Supabase, não substituto: aquele restaura o banco inteiro
 * num ponto no tempo; este permite abrir o arquivo, conferir um registro e
 * restaurar UMA tabela sem derrubar o resto.
 *
 * Usa service_role porque não há usuário logado numa execução de cron — e é
 * exatamente por isso que a rota é protegida por segredo compartilhado.
 */

const TABLES = [
  'profiles',
  'drivers',
  'vehicles',
  'vehicle_documents',
  'routes',
  'passengers',
  'trips',
  'trip_passengers',
  'checkins',
  'categories',
  'transactions',
] as const

export const maxDuration = 60

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET

  // Sem segredo configurado a rota fica FECHADA. O contrário — abrir por padrão —
  // exporia todo o banco a quem descobrisse a URL.
  if (!secret) {
    return NextResponse.json({ error: 'Backup não configurado.' }, { status: 503 })
  }

  if (request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  }

  const supabase = createAdminClient()
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')

  const snapshot: Record<string, unknown[]> = {}
  const counts: Record<string, number> = {}

  try {
    for (const table of TABLES) {
      const { data, error } = await supabase.from(table).select('*')
      if (error) throw new Error(`${table}: ${error.message}`)

      snapshot[table] = data ?? []
      counts[table] = data?.length ?? 0
    }

    const body = JSON.stringify(
      { generatedAt: new Date().toISOString(), counts, data: snapshot },
      null,
      0,
    )

    const { error: uploadError } = await supabase.storage
      .from('backups')
      .upload(`${stamp}.json`, new Blob([body], { type: 'application/json' }), {
        contentType: 'application/json',
        upsert: false,
      })

    if (uploadError) throw new Error(uploadError.message)

    return NextResponse.json({ ok: true, file: `${stamp}.json`, counts })
  } catch (error) {
    console.error('[backup]', error)
    return NextResponse.json({ error: 'Falha ao gerar o backup.' }, { status: 500 })
  }
}
