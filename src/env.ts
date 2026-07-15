import { z } from 'zod'

/**
 * Validação das variáveis de ambiente no boot.
 * Falhar aqui, com mensagem clara, é melhor do que um `undefined`
 * silencioso chegando ao cliente Supabase em produção.
 */
const serverSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  NEXT_PUBLIC_APP_URL: z.url(),
})

const clientSchema = serverSchema.pick({
  NEXT_PUBLIC_SUPABASE_URL: true,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: true,
  NEXT_PUBLIC_APP_URL: true,
})

/**
 * O Next.js só substitui `process.env.X` estaticamente quando `X` é
 * acessado de forma literal — por isso o objeto é montado à mão.
 */
const raw = {
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000',
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
}

const isServer = typeof window === 'undefined'
const parsed = isServer ? serverSchema.safeParse(raw) : clientSchema.safeParse(raw)

if (!parsed.success) {
  const missing = Object.keys(z.flattenError(parsed.error).fieldErrors).join(', ')
  throw new Error(`Variáveis de ambiente inválidas ou ausentes: ${missing}`)
}

export const env = parsed.data as z.infer<typeof serverSchema>
