'use client'

import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { useActionForm } from '@/hooks/use-action-form'
import { resetDriverPassword } from '../actions'
import type { Driver } from '../queries'
import { driverResetPasswordSchema } from '../schemas'

/**
 * O motorista esquece a senha na estrada e nem sempre tem acesso ao e-mail.
 * O admin define uma senha provisória e passa por telefone.
 */
export function ResetPasswordDialog({
  driver,
  open,
  onOpenChange,
}: {
  driver: Driver
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { form, submit, isPending } = useActionForm({
    schema: driverResetPasswordSchema,
    defaultValues: { id: driver.id, password: '' },
    action: resetDriverPassword,
    successMessage: 'Senha redefinida.',
    onSuccess: () => {
      onOpenChange(false)
      form.reset({ id: driver.id, password: '' })
    },
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Redefinir senha</DialogTitle>
          <DialogDescription>
            Nova senha de acesso de {driver.full_name}.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={submit} className="space-y-4">
            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Nova senha</FormLabel>
                  <FormControl>
                    <Input type="text" autoComplete="new-password" autoFocus {...field} />
                  </FormControl>
                  <FormDescription>Anote antes de salvar — ela não é exibida depois.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={isPending}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="size-4 animate-spin" aria-hidden />}
                Redefinir
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
