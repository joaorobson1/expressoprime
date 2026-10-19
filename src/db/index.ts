import 'server-only'

import { Pool } from '@neondatabase/serverless'
import { sql } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/neon-serverless'
import { env } from '@/env'
import * as schema from './schema'

/**
 * Conexão com o Neon.
 *
 * Usa o driver WebSocket (Pool) e não o HTTP: precisamos de transações
 * interativas para `withUser` — o `set_config` e a escrita têm de rodar na
 * MESMA transação, senão o trigger de auditoria não sabe quem agiu.
 *
 * Só existe no servidor (`server-only`): o navegador nunca fala com o banco.
 */
const globalForDb = globalThis as unknown as { pool?: Pool }

// Reaproveita o pool entre hot reloads em desenvolvimento.
const pool = globalForDb.pool ?? new Pool({ connectionString: env.DATABASE_URL })
if (process.env.NODE_ENV !== 'production') globalForDb.pool = pool

export const db = drizzle({ client: pool, schema })

export type Db = typeof db
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

/**
 * Executa `fn` numa transação marcada com o perfil de quem está agindo.
 *
 * Os triggers leem esse valor por `public.app_user_id()`: é ele que preenche
 * `created_by`, `boarded_by`, o autor do check-in e o `actor_id` da auditoria.
 * TODA escrita da aplicação deve passar por aqui.
 */
export async function withUser<T>(profileId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.user_id', ${profileId}, true)`)
    return fn(tx)
  })
}

export { schema }
