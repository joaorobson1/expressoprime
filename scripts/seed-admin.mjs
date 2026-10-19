/**
 * Cria (ou promove) o primeiro administrador.
 *
 *   npm run seed:admin -- <email> <senha> "<Nome Completo>"
 *
 * 1. Cria a conta no Neon Auth (se ainda não existir).
 * 2. Liga a conta a um profile com role 'admin' — é ESSE papel que o app usa.
 * 3. Lembra de marcar o usuário como admin também no Neon Console: o plugin
 *    admin do Neon Auth exige isso para o app criar contas de motorista.
 */
import { Pool } from '@neondatabase/serverless'

const [email, password, fullName] = process.argv.slice(2)
if (!email || !password || !fullName) {
  console.error('Uso: npm run seed:admin -- <email> <senha> "<Nome Completo>"')
  process.exit(1)
}

const { DATABASE_URL, NEON_AUTH_BASE_URL, NEXT_PUBLIC_APP_URL } = process.env
if (!DATABASE_URL || !NEON_AUTH_BASE_URL) {
  console.error('Defina DATABASE_URL e NEON_AUTH_BASE_URL no .env.local.')
  process.exit(1)
}

const pool = new Pool({ connectionString: DATABASE_URL })

async function findAuthUserId() {
  // O Neon Auth guarda os usuários no próprio banco, no schema neon_auth.
  const { rows } = await pool.query(
    'select id from neon_auth."user" where lower(email) = lower($1) limit 1',
    [email],
  )
  return rows[0]?.id ?? null
}

try {
  let authUserId = await findAuthUserId()

  if (!authUserId) {
    const response = await fetch(`${NEON_AUTH_BASE_URL.replace(/\/$/, '')}/sign-up/email`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000',
      },
      body: JSON.stringify({ email, password, name: fullName }),
    })
    if (!response.ok) {
      console.error(`✗ Neon Auth recusou o cadastro (${response.status}):`, await response.text())
      console.error('  Confira se "Email and password" está habilitado em Neon Console → Auth.')
      process.exit(1)
    }
    authUserId = await findAuthUserId()
    console.log('✓ Conta criada no Neon Auth.')
  } else {
    console.log('✓ Conta já existia no Neon Auth (a senha NÃO foi alterada).')
  }

  if (!authUserId) throw new Error('Conta criada, mas não encontrada em neon_auth."user".')

  await pool.query(
    `insert into public.profiles (auth_user_id, full_name, email, role, is_active)
     values ($1, $2, lower($3), 'admin', true)
     on conflict (auth_user_id) do update
       set role = 'admin', is_active = true, full_name = excluded.full_name`,
    [authUserId, fullName, email],
  )

  console.log(`✓ Administrador pronto no app: ${email}`)
  console.log('')
  console.log('  Último passo (uma vez): Neon Console → Auth → Users → ⋯ ao lado deste')
  console.log('  usuário → "Make admin". Sem isso o app não consegue criar motoristas.')
} catch (error) {
  console.error('✗', error.message)
  console.error('  As migrations já foram aplicadas? (npm run db:migrate)')
  process.exitCode = 1
} finally {
  await pool.end()
}
