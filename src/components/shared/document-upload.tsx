'use client'

import { Eye, FileText, Loader2, Trash2, Upload } from 'lucide-react'
import { useRef, useState, useTransition } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import type { STORAGE_BUCKETS } from '@/core/constants'
import { getDocumentUrl } from '@/features/storage/actions'
import { createClient } from '@/lib/supabase/client'

type Bucket = (typeof STORAGE_BUCKETS)[keyof typeof STORAGE_BUCKETS]

const MAX_BYTES = 10 * 1024 * 1024
const ACCEPTED = 'image/jpeg,image/png,image/webp,application/pdf'

/**
 * Upload de documento.
 *
 * O arquivo vai DIRETO do navegador para o Supabase Storage — não passa pelo
 * servidor do Next. Isso evita o limite de corpo da Server Action, não ocupa a
 * memória da função serverless e faz o upload de uma foto de 8 MB terminar em
 * uma viagem de rede em vez de duas.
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

    setUploading(true)

    const extension = file.name.split('.').pop()?.toLowerCase() ?? 'bin'
    // Nome novo a cada upload: reaproveitar o nome faria o CDN servir a versão
    // antiga em cache, e o usuário juraria que o upload não funcionou.
    const path = `${folder}/${crypto.randomUUID()}.${extension}`

    const supabase = createClient()
    const { error } = await supabase.storage.from(bucket).upload(path, file, {
      cacheControl: '3600',
      upsert: false,
    })

    setUploading(false)

    if (error) {
      toast.error('Falha no upload. Verifique a conexão e tente de novo.')
      return
    }

    startTransition(async () => {
      await onUploaded(path)
      toast.success('Documento anexado.')
    })
  }

  function openDocument() {
    if (!currentPath) return

    startTransition(async () => {
      const result = await getDocumentUrl({ bucket, path: currentPath })

      if (result.ok) {
        window.open(result.data.url, '_blank', 'noopener')
      } else {
        toast.error(result.error)
      }
    })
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
        accept={ACCEPTED}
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
