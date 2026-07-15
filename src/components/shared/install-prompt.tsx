'use client'

import { Download, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const DISMISSED_KEY = 'expressoprime:install-dismissed'

/**
 * Convite para instalar o app na tela inicial.
 *
 * Instalado, o app abre em tela cheia, guarda o cache entre sessões e o
 * motorista o acha pelo ícone — não por um link no navegador. Aparece só depois
 * que o navegador confirma que a instalação é possível (`beforeinstallprompt`);
 * um botão que às vezes não faz nada seria pior do que botão nenhum.
 */
export function InstallPrompt() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null)

  useEffect(() => {
    if (localStorage.getItem(DISMISSED_KEY)) return

    const onPrompt = (event: Event) => {
      event.preventDefault()
      setDeferred(event as BeforeInstallPromptEvent)
    }

    window.addEventListener('beforeinstallprompt', onPrompt)
    return () => window.removeEventListener('beforeinstallprompt', onPrompt)
  }, [])

  if (!deferred) return null

  const dismiss = () => {
    localStorage.setItem(DISMISSED_KEY, '1')
    setDeferred(null)
  }

  return (
    <div className="flex items-center gap-3 rounded-xl border bg-card p-3 shadow-sm">
      <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
        <Download className="size-4" aria-hidden />
      </div>

      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">Instalar o app</p>
        <p className="text-xs text-muted-foreground">
          Abre mais rápido e funciona sem internet.
        </p>
      </div>

      <Button
        size="sm"
        onClick={async () => {
          await deferred.prompt()
          await deferred.userChoice
          setDeferred(null)
        }}
      >
        Instalar
      </Button>

      <Button variant="ghost" size="icon" className="size-8" onClick={dismiss} aria-label="Dispensar">
        <X className="size-3.5" aria-hidden />
      </Button>
    </div>
  )
}
