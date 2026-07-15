'use client'

import { Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'

/** Imprime a lista de embarque (o CSS `@media print` cuida do resto). */
export function PrintButton() {
  return (
    <Button
      variant="outline"
      size="icon"
      onClick={() => window.print()}
      aria-label="Imprimir lista de passageiros"
    >
      <Printer className="size-4" aria-hidden />
    </Button>
  )
}
