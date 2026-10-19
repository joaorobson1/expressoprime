'use client'

import { Loader2, QrCode } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { ROUTES } from '@/core/constants'
import { resolveTripByCode } from '../actions'

/**
 * Leitor de QR Code da viagem.
 *
 * Usa a `BarcodeDetector` NATIVA do navegador — zero dependência, zero
 * megabytes a mais no bundle que o motorista baixa no 3G. Onde ela não existe
 * (iOS Safari, hoje), a alternativa não é uma tela de erro: é o campo para
 * digitar o código, que resolve o mesmo problema.
 */
export function QrScanner() {
  const router = useRouter()
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)

  const [open, setOpen] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [code, setCode] = useState('')
  const [isPending, startTransition] = useTransition()

  // `useSyncExternalStore` em vez de setState num efeito: o snapshot do servidor
  // é `false`, então não há mismatch de hidratação nem render em cascata.
  const supported = useSyncExternalStore(
    () => () => {},
    () => 'BarcodeDetector' in window,
    () => false,
  )

  const go = (value: string) => {
    startTransition(async () => {
      let result: Awaited<ReturnType<typeof resolveTripByCode>>
      try {
        result = await resolveTripByCode({ code: value })
      } catch {
        // Offline a Server Action LANÇA — sem isto a tela cairia no error boundary.
        toast.error('Sem conexão. Abra a viagem pela lista quando o sinal voltar.')
        return
      }

      if (result.ok) {
        setOpen(false)
        router.push(ROUTES.driverCheckin(result.data.id))
      } else {
        toast.error(result.error)
      }
    })
  }

  useEffect(() => {
    if (!open || !supported) return

    let cancelled = false
    let frame = 0

    async function start() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          // A traseira: a frontal apontaria para o rosto do motorista.
          video: { facingMode: 'environment' },
        })

        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop())
          return
        }

        streamRef.current = stream
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          await videoRef.current.play()
        }

        setScanning(true)

        // @ts-expect-error — BarcodeDetector ainda não está no lib.dom padrão.
        const detector = new BarcodeDetector({ formats: ['qr_code'] })

        const tick = async () => {
          if (cancelled || !videoRef.current) return

          try {
            const codes = await detector.detect(videoRef.current)
            const value = codes[0]?.rawValue

            if (value) {
              cancelled = true
              go(value)
              return
            }
          } catch {
            // Frame ruim (foco, luz) — só tenta o próximo.
          }

          frame = requestAnimationFrame(() => void tick())
        }

        void tick()
      } catch {
        toast.error('Não foi possível acessar a câmera. Digite o código abaixo.')
        setScanning(false)
      }
    }

    void start()

    return () => {
      cancelled = true
      cancelAnimationFrame(frame)
      streamRef.current?.getTracks().forEach((track) => track.stop())
      streamRef.current = null
      setScanning(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, supported])

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="lg" className="w-full">
          <QrCode className="size-4" aria-hidden />
          Ler QR Code da viagem
        </Button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Abrir viagem pelo QR</DialogTitle>
          <DialogDescription>
            Aponte para o QR Code impresso na lista de embarque.
          </DialogDescription>
        </DialogHeader>

        {supported && (
          <div className="relative overflow-hidden rounded-xl bg-black">
            <video
              ref={videoRef}
              playsInline
              muted
              className="aspect-square w-full object-cover"
            />
            {/* Mira: sem ela o motorista não sabe onde enquadrar. */}
            <div
              className="pointer-events-none absolute inset-8 rounded-xl border-2 border-white/70"
              aria-hidden
            />
            {!scanning && (
              <div className="absolute inset-0 flex items-center justify-center">
                <Loader2 className="size-6 animate-spin text-white" aria-hidden />
              </div>
            )}
          </div>
        )}

        <form
          onSubmit={(event) => {
            event.preventDefault()
            if (code.trim()) go(code)
          }}
          className="space-y-2"
        >
          <p className="text-sm text-muted-foreground">
            {supported ? 'Ou digite o código:' : 'Digite o código da viagem:'}
          </p>

          <div className="flex gap-2">
            <Input
              value={code}
              onChange={(event) => setCode(event.target.value.toUpperCase())}
              placeholder="EP-4F7K2"
              className="tabular uppercase"
              autoFocus={!supported}
            />
            <Button type="submit" disabled={isPending || !code.trim()}>
              {isPending && <Loader2 className="size-4 animate-spin" aria-hidden />}
              Abrir
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
