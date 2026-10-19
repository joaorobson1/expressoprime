'use client'

import { Eye, FileText, Loader2, Trash2, Upload } from 'lucide-react'
import { useRef, useState, useTransition } from 'react'
import { toast } from 'sonner'
import { upload } from '@vercel/blob/client'
import { Button } from '@/components/ui/button'
import type { STORAGE_BUCKETS } from '@/core/constants'

type Bucket = (typeof STORAGE_BUCKETS)[keyof typeof STORAGE_BUCKETS]

const MAX_BYTES = 10 * 1024 * 1024
const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
const EXTENSION: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
}

/**
 * Upload de documento.
 *
 * O arquivo vai DIRETO do navegador para o Vercel Blob (privado) — não passa
 * pelo servidor do Next, cujo limite de corpo é 4,5 MB. O servidor só emite o
 * token, depois de conferir se a pessoa pode gravar naquela pasta
 * (/api/files/upload).
 *
 * A Server Action só grava o CAMINHO no registro, depois que o arquivo já subiu.
 */
export function DocumentUpload({
  bucket,
  folder,
  currentPath,
  onUploaded,
  onRemoved,
  label = 'Documento',
}: {
  bucket: Bucket
  /** Pasta dentro do bucket — normalmente o id do dono (as policies usam isso). */
  folder: string
  currentPath?: string | null
  onUploaded: (path: string) => Promise<void> | void
  onRemoved?: () => Promise<void> | void
  label?: string
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [isPending, startTransition] = useTransition()

  async function handleFile(file: File) {
    if (file.size > MAX_BYTES) {
      toast.error('Arquivo acima de 10 MB.')
      return
    }
    // A extensão sai do TIPO real do arquivo, não do nome (que o usuário escolhe).
    const extension = EXTENSION[file.type]
    if (!extension) {
      toast.error('Envie uma foto (JPG, PNG, WebP) ou um PDF.')
      return
    }

    setUploading(true)
    let pathname: string
    try {
      // O Blob acrescenta um sufixo aleatório: nome novo a cada upload, sem
      // risco de servir uma versão antiga em cache.
      const blob = await upload(`${bucket}/${folder}/documento.${extension}`, file, {
        access: 'private',
        handleUploadUrl: '/api/files/upload',
        contentType: file.type,
      })
      pathname = blob.pathname
    } catch {
      toast.error('Falha no upload. Verifique a conexão e tente de novo.')
      return
    } finally {
      setUploading(false)
    }

    startTransition(async () => {
      try {
        await onUploaded(pathname)
      } catch {
        toast.error('O arquivo subiu, mas não foi possível vinculá-lo. Tente de novo.')
      }
    })
  }

  function openDocument() {
    if (!currentPath) return
    // A rota confere a permissão a cada abertura; o link do Blob nunca chega ao navegador.
    window.open(`/api/files?path=${encodeURIComponent(currentPath)}`, '_blank', 'noopener')
  }

  const busy = uploading || isPending

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{label}</p>

      {currentPath ? (
        <div className="flex items-center gap-2 rounded-lg border bg-muted/30 p-2.5">
          <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className="flex-1 truncate text-sm">Documento anexado</span>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-8"
            onClick={openDocument}
            disabled={busy}
            aria-label="Abrir documento"
          >
            {isPending ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
            ) : (
              <Eye className="size-3.5" aria-hidden />
            )}
          </Button>

          {onRemoved && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8 text-muted-foreground hover:text-destructive"
              onClick={() => startTransition(async () => void (await onRemoved()))}
              disabled={busy}
              aria-label="Remover documento"
            >
              <Trash2 className="size-3.5" aria-hidden />
            </Button>
          )}
        </div>
      ) : (
        <>
          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={() => inputRef.current?.click()}
            disabled={busy}
          >
            {uploading ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <Upload className="size-4" aria-hidden />
            )}
            {uploading ? 'Enviando…' : 'Anexar arquivo'}
          </Button>
          <p className="text-xs text-muted-foreground">
            Foto ou PDF, até 10 MB. O arquivo fica privado.
          </p>
        </>
      )}

      <input
        ref={inputRef}
        type="file"
        accept={TYPES.join(',')}
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (file) void handleFile(file)
          event.target.value = ''
        }}
      />
    </div>
  )
}
