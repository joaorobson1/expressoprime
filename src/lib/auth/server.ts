import 'server-only'

import { createNeonAuth } from '@neondatabase/auth/next/server'
import { env } from '@/env'

/**
 * Neon Auth (Better Auth gerenciado). Cuida APENAS de identidade: login,
 * sessão, senha. O papel no app (admin/motorista) vive em `profiles.role` —
 * ver features/auth/queries.ts.
 */
export const auth = createNeonAuth({
  baseUrl: env.NEON_AUTH_BASE_URL,
  cookies: {
    secret: env.NEON_AUTH_COOKIE_SECRET,
    // `lax`: o link de redefinição de senha chega do e-mail (navegação de
    // outro site); com `strict` o cookie não iria junto nessa primeira visita.
    sameSite: 'lax',
  },
})
