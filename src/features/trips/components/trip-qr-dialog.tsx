'use client'

import { QrCode } from 'lucide-react'
import { useState } from 'react'
import QRCode from 'react-qr-code'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'

/**
 * QR Code da viagem.
 *
 * Contém o código curto (EP-XXXXX), não a URL: o leitor de check-in resolve o
 * código pelo banco, então o QR continua válido mesmo se o domínio mudar.
 */
export function TripQrDialog({ code, routeName }: { code: string; routeName: string }) {
  const [open, setOpen] = useState(false)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="icon" aria-label="QR Code da viagem">
          <QrCode className="size-4" aria-hidden />
        </Button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-xs">
        <DialogHeader>
          <DialogTitle>QR Code da viagem</DialogTitle>
          <DialogDescription>{routeName}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col items-center gap-4 pb-2">
          {/* Fundo branco fixo: em dark mode, um QR escuro não é legível pela câmera. */}
          <div className="rounded-xl bg-white p-4">
            <QRCode value={code} size={180} level="M" />
          </div>
          <p className="tabular text-lg font-semibold tracking-wide">{code}</p>
        </div>
      </DialogContent>
    </Dialog>
  )
}
