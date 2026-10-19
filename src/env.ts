import { z } from 'zod'

/**
 * Validação das variáveis de ambiente no boot.
 * Falhar aqui, com mensagem clara, é melhor do que um `undefined` silencioso
 * chegando ao banco ou ao Auth em produção.
 *
 * Nenhuma variável de servidor é exposta ao cliente: o navegador não fala com
 * o banco nem com o Auth diretamente (o Auth passa por /api/auth).
 */
const serverSchema = z.object({
  DATABASE_URL: z.string().min(1),
  NEON_AUTH_BASE_URL: z.url(),
  NEON_AUTH_COOKIE_SECRET: z.string().min(32, 'NEON_AUTH_COOKIE_SECRET precisa de 32+ caracteres'),
  NEXT_PUBLIC_APP_URL: z.url(),
  CRON_SECRET: z.string().min(16).optional(),
})

const clientSchema = serverSchema.pick({ NEXT_PUBLIC_APP_URL: true })

/**
 * O Next.js só substitui `process.env.X` estaticamente quando `X` é
 * acessado de forma literal — por isso o objeto é montado à mão.
 */
const raw = {
  DATABASE_URL: process.env.DATABASE_URL,
  NEON_AUTH_BASE_URL: process.env.NEON_AUTH_BASE_URL,
  NEON_AUTH_COOKIE_SECRET: process.env.NEON_AUTH_COOKIE_SECRET,
  NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000',
  CRON_SECRET: process.env.CRON_SECRET || undefined,
}

const isServer = typeof window === 'undefined'
const parsed = isServer ? serverSchema.safeParse(raw) : clientSchema.safeParse(raw)

if (!parsed.success) {
  const missing = Object.keys(z.flattenError(parsed.error).fieldErrors).join(', ')
  throw new Error(`Variáveis de ambiente inválidas ou ausentes: ${missing}`)
}

export const env = parsed.data as z.infer<typeof serverSchema>
