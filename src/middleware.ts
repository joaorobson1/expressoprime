import { NextResponse, type NextRequest } from 'next/server'
import { updateSession } from '@/lib/supabase/middleware'
import type { UserRole } from '@/types/database.types'

/** Rotas acessíveis sem sessão. */
const PUBLIC_PATHS = ['/login', '/recuperar-senha', '/redefinir-senha', '/offline', '/auth']

/** Prefixos exclusivos do administrador. */
const ADMIN_PATHS = [
  '/dashboard',
  '/passageiros',
  '/motoristas',
  '/veiculos',
  '/rotas',
  '/viagens',
  '/financeiro',
  '/relatorios',
  '/configuracoes',
]

/** Prefixos exclusivos do motorista. */
const DRIVER_PATHS = ['/motorista']

const startsWithAny = (pathname: string, prefixes: string[]) =>
  prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`))

const homeFor = (role: UserRole) => (role === 'admin' ? '/dashboard' : '/motorista')

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  const { response, user } = await updateSession(request)

  const isPublic = startsWithAny(pathname, PUBLIC_PATHS)

  // 1. Sem sessão: manda para o login guardando o destino pretendido.
  if (!user) {
    if (isPublic) return response
    const login = request.nextUrl.clone()
    login.pathname = '/login'
    login.searchParams.set('next', pathname)
    return NextResponse.redirect(login)
  }

  // O papel vem de `app_metadata` — que só o service_role escreve. Usar
  // `user_metadata` aqui seria falha de segurança: o próprio usuário consegue
  // alterá-lo via updateUser() e se promoveria a admin.
  const role = (user.app_metadata?.role as UserRole | undefined) ?? 'driver'

  // 2. Logado tentando ver o login: vai para a home do seu papel.
  if (isPublic && pathname !== '/offline') {
    return NextResponse.redirect(new URL(homeFor(role), request.url))
  }

  // 3. Raiz: cada papel tem uma home diferente.
  if (pathname === '/') {
    return NextResponse.redirect(new URL(homeFor(role), request.url))
  }

  // 4. RBAC. A RLS já barraria os dados; isto evita a tela vazia e o 403.
  if (role === 'driver' && startsWithAny(pathname, ADMIN_PATHS)) {
    return NextResponse.redirect(new URL('/motorista', request.url))
  }
  if (role === 'admin' && startsWithAny(pathname, DRIVER_PATHS)) {
    return NextResponse.redirect(new URL('/dashboard', request.url))
  }

  return response
}

export const config = {
  matcher: [
    /*
     * Tudo, EXCETO:
     *
     * - `api/` — as rotas de API autenticam por conta própria e respondem
     *   401/403 em JSON. Se passassem por aqui, o cron de backup (que se
     *   identifica por `Authorization: Bearer`, sem cookie de sessão) seria
     *   redirecionado para /login e o backup nunca rodaria.
     * - `sw.js` — redirecionar o service worker para /login quebraria o app
     *   offline.
     * - assets estáticos.
     */
    '/((?!api/|_next/static|_next/image|favicon.ico|icons|sw.js|manifest.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|woff2?)$).*)',
  ],
}
