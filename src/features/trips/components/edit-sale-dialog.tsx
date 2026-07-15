'use client'

import { Loader2 } from 'lucide-react'
import { CurrencyInput } from '@/components/shared/masked-inputs'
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
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { PAYMENT_METHOD_OPTIONS } from '@/core/constants'
import { useActionForm } from '@/hooks/use-action-form'
import { updateTripPassenger } from '../actions'
import type { TripPassenger } from '../queries'
import { updateTripPassengerSchema } from '../schemas'

/**
 * Edita a VENDA, não o cadastro do passageiro.
 *
 * Alterar o preço aqui atualiza automaticamente o lançamento de receita — é o
 * trigger `sync_ticket_revenue` que mantém os dois em sincronia.
 */
export function EditSaleDialog({
  passenger,
  open,
  onOpenChange,
}: {
  passenger: TripPassenger
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { form, submit, isPending } = useActionForm({
    schema: updateTripPassengerSchema,
    defaultValues: {
      id: passenger.id,
      price: passenger.price,
      payment_method: passenger.payment_method,
      pickup_point: passenger.pickup_point ?? '',
      notes: passenger.notes ?? '',
    },
    action: updateTripPassenger,
    successMessage: 'Passagem atualizada.',
    onSuccess: () => onOpenChange(false),
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Editar passagem</DialogTitle>
          <DialogDescription>
            {passenger.full_name} — o financeiro é atualizado automaticamente.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={submit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="price"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Valor cobrado</FormLabel>
                    <FormControl>
                      <CurrencyInput value={field.value ?? 0} onChange={field.onChange} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="payment_method"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Pagamento</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {PAYMENT_METHOD_OPTIONS.map((o) => (
                          <SelectItem key={o.value} value={o.value}>
                            {o.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="pickup_point"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Ponto de embarque</FormLabel>
                  <FormControl>
                    <Input {...field} value={field.value ?? ''} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Observações</FormLabel>
                  <FormControl>
                    <Textarea rows={2} {...field} value={field.value ?? ''} />
                  </FormControl>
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
                Salvar
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
