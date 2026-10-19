import { handleUpload, type HandleUploadBody } from '@vercel/blob/client'
import { NextResponse } from 'next/server'
import { getSessionUser } from '@/features/auth/queries'
import { ALLOWED_CONTENT_TYPES, canAccessFile, MAX_FILE_BYTES } from '@/lib/storage/access'

/**
 * Gera o token para o upload ir DIRETO do navegador ao Blob.
 *
 * Direto porque a função da Vercel aceita no máximo 4,5 MB de corpo — a foto de
 * um documento passa disso com facilidade. O token só sai depois de conferir
 * quem é e se pode gravar NAQUELA pasta; tipo e tamanho são travados no token.
 *
 * O caminho do arquivo é gravado no registro pela Server Action chamada pelo
 * cliente após o upload (não usamos onUploadCompleted: ele não funciona em
 * localhost e duplicaria a regra).
 */
export async function POST(request: Request) {
  const body = (await request.json()) as HandleUploadBody

  try {
    const json = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        const user = await getSessionUser()
        if (!user) throw new Error('Não autenticado.')
        if (!(await canAccessFile(user, pathname))) throw new Error('Sem permissão para esta pasta.')

        return {
          allowedContentTypes: ALLOWED_CONTENT_TYPES,
          maximumSizeInBytes: MAX_FILE_BYTES,
          addRandomSuffix: true,
        }
      },
      onUploadCompleted: async () => {},
    })

    return NextResponse.json(json)
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 400 })
  }
}
