import { NextResponse, type NextRequest } from 'next/server'
import { auth } from '@/lib/auth/server'

/**
 * Proxy (o antigo middleware — renomeado no Next 16).
 *
 * Faz só uma coisa: sem sessão, manda para o login (e renova a sessão quando
 * precisa). O papel (admin × motorista) NÃO é decidido aqui: ele vive no banco,
 * e os layouts de servidor (`requireRole`) redirecionam quem entrar na área
 * errada. Consultar o banco a cada request no proxy seria lento e duplicado.
 */

/** Rotas acessíveis sem sessão. */
const PUBLIC_PATHS = ['/login', '/recuperar-senha', '/redefinir-senha', '/offline']

const startsWithAny = (pathname: string, prefixes: string[]) =>
  prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`))

const requireSession = auth.middleware({ loginUrl: '/login' })

export async function proxy(request: NextRequest) {
  if (startsWithAny(request.nextUrl.pathname, PUBLIC_PATHS)) return NextResponse.next()
  return requireSession(request)
}

export const config = {
  matcher: [
    /*
     * Tudo, EXCETO:
     *
     * - `api/` — as rotas de API autenticam por conta própria e respondem
     *   401/403 em JSON (o cron de backup se identifica por Bearer, sem cookie;
     *   `/api/auth` é o próprio Neon Auth).
     * - `sw.js` — redirecionar o service worker para /login quebraria o offline.
     * - assets estáticos.
     */
    '/((?!api/|_next/static|_next/image|favicon.ico|icons|sw.js|manifest.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|woff2?)$).*)',
  ],
}
