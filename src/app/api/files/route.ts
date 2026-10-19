import { get } from '@vercel/blob'
import { type NextRequest, NextResponse } from 'next/server'
import { getSessionUser } from '@/features/auth/queries'
import { canAccessFile } from '@/lib/storage/access'

/**
 * Entrega um arquivo do Blob PRIVADO a quem tem direito a ele.
 *
 * A autorização fica aqui, junto da leitura (e não no proxy): um erro de
 * configuração no proxy não pode expor RG ou CNH de ninguém.
 */
export async function GET(request: NextRequest) {
  const user = await getSessionUser()
  if (!user) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 })

  const pathname = request.nextUrl.searchParams.get('path')
  if (!pathname || !(await canAccessFile(user, pathname))) {
    // 404 também para "sem permissão": não confirma que o arquivo existe.
    return new NextResponse('Não encontrado', { status: 404 })
  }

  const result = await get(pathname, { access: 'private' })
  if (result?.statusCode !== 200) return new NextResponse('Não encontrado', { status: 404 })

  return new NextResponse(result.stream, {
    headers: {
      'Content-Type': result.blob.contentType,
      'X-Content-Type-Options': 'nosniff',
      // Documento pessoal: nada em disco, nem no navegador nem no CDN.
      'Cache-Control': 'private, no-store',
    },
  })
}
