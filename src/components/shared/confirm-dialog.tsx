'use client'

import { Loader2 } from 'lucide-react'
import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { buttonVariants } from '@/components/ui/button'
import type { ActionResult } from '@/core/result'
import { cn } from '@/lib/utils'

/**
 * Confirmação de ação destrutiva.
 *
 * Recebe a Server Action e o PAYLOAD separados — nunca uma closure
 * `() => deleteX({ id })`. Server Actions atravessam a fronteira
 * servidor → cliente (o `'use server'` as marca como referência); uma closure
 * comum, não: o React lança "Functions cannot be passed directly to Client
 * Components". Como este diálogo é usado tanto de dentro de outros componentes
 * de cliente quanto direto de páginas (Server Components), a API precisa
 * funcionar nos dois casos.
 *
 * O resultado (`ActionResult`) já vira toast de sucesso ou de erro aqui dentro,
 * então nenhuma tela reimplementa esse try/catch.
 */
export function ConfirmDialog<TInput>({
  trigger,
  title,
  description,
  confirmLabel = 'Confirmar',
  action,
  payload,
  successMessage,
  destructive = true,
}: {
  trigger: React.ReactNode
  title: string
  description: string
  confirmLabel?: string
  action: (input: TInput) => Promise<ActionResult<unknown>>
  payload: TInput
  successMessage?: string
  destructive?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [isPending, startTransition] = useTransition()

  function handleConfirm(event: React.MouseEvent) {
    event.preventDefault()

    startTransition(async () => {
      const result = await action(payload)

      if (result.ok) {
        toast.success(successMessage ?? 'Ação concluída.')
        setOpen(false)
      } else {
        toast.error(result.error)
      }
    })
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>

      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>

        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            onClick={handleConfirm}
            disabled={isPending}
            className={cn(destructive && buttonVariants({ variant: 'destructive' }))}
          >
            {isPending && <Loader2 className="size-4 animate-spin" aria-hidden />}
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
