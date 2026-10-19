/**
 * Aplica as migrations SQL de db/migrations/ no banco Neon, em ordem.
 *
 *   npm run db:migrate
 *
 * Cada arquivo roda numa transação e fica registrado em public._migrations —
 * rodar de novo só aplica o que ainda não foi aplicado. O SQL é a fonte de
 * verdade do schema (triggers, views e funções não cabem num gerador de ORM).
 */

import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Pool } from '@neondatabase/serverless'

const url = process.env.DATABASE_URL
if (!url) {
  console.error('Defina DATABASE_URL (ex.: em .env.local) — use a connection string do Neon.')
  process.exit(1)
}

const dir = join(process.cwd(), 'db', 'migrations')
const pool = new Pool({ connectionString: url })
const client = await pool.connect()

try {
  await client.query(`
    create table if not exists public._migrations (
      name       text primary key,
      applied_at timestamptz not null default now()
    )
  `)

  const { rows } = await client.query('select name from public._migrations')
  const applied = new Set(rows.map((r) => r.name))
  const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort()

  let count = 0
  for (const file of files) {
    if (applied.has(file)) continue

    const sql = await readFile(join(dir, file), 'utf8')
    process.stdout.write(`→ ${file} … `)
    try {
      await client.query('begin')
      await client.query(sql)
      await client.query('insert into public._migrations (name) values ($1)', [file])
      await client.query('commit')
      console.log('ok')
      count++
    } catch (error) {
      await client.query('rollback')
      console.log('FALHOU')
      throw error
    }
  }

  console.log(count ? `${count} migration(s) aplicada(s).` : 'Banco já está atualizado.')
} finally {
  client.release()
  await pool.end()
}
