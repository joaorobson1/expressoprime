/**
 * Cria (ou promove) o primeiro administrador.
 *
 * O papel é gravado em `app_metadata`, que SÓ a service_role escreve — o
 * middleware confia nele para o roteamento. Se fosse `user_metadata`, o próprio
 * usuário poderia se promover a admin chamando updateUser().
 *
 *   node scripts/seed-admin.mjs <email> <senha> "<Nome Completo>"
 */
import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'

// Lê o .env.local sem dependência externa.
for (const line of readFileSync('.env.local', 'utf8').split('\n')) {
  const match = line.match(/^([A-Z0-9_]+)=(.*)$/)
  if (match) process.env[match[1]] ??= match[2].trim()
}

const [email, password, fullName] = process.argv.slice(2)

if (!email || !password || !fullName) {
  console.error('Uso: node scripts/seed-admin.mjs <email> <senha> "<Nome Completo>"')
  process.exit(1)
}

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } },
)

const { data: existing } = await supabase.auth.admin.listUsers({ page: 1, perPage: 1000 })
const found = existing?.users.find((u) => u.email === email)

let userId

if (found) {
  const { data, error } = await supabase.auth.admin.updateUserById(found.id, {
    password,
    app_metadata: { role: 'admin' },
    user_metadata: { full_name: fullName },
  })
  if (error) throw error
  userId = data.user.id
  console.log('✓ Usuário já existia — senha redefinida e promovido a admin.')
} else {
  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { role: 'admin' },
    user_metadata: { full_name: fullName },
  })
  if (error) throw error
  userId = data.user.id
  console.log('✓ Usuário criado no Auth.')
}

// O trigger `on_auth_user_created` já criou o profile com role 'driver'
// (o default). Aqui alinhamos a tabela ao app_metadata.
const { error: profileError } = await supabase
  .from('profiles')
  .update({ role: 'admin', full_name: fullName, is_active: true })
  .eq('id', userId)

if (profileError) {
  console.error('✗ Falha ao atualizar o profile:', profileError.message)
  console.error('  As migrations já foram aplicadas? (supabase/apply-all.sql)')
  process.exit(1)
}

console.log(`✓ Administrador pronto: ${email}`)
