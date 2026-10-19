import { auth } from '@/lib/auth/server'

/** Proxy das chamadas do cliente para o Neon Auth (sessão, redefinição de senha). */
export const { GET, POST } = auth.handler()
