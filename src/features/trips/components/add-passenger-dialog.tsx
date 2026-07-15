'use client'

import { Loader2, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { CpfInput, CurrencyInput, PhoneInput } from '@/components/shared/masked-inputs'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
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
import { addPassengerToTrip } from '../actions'
import { addTripPassengerSchema } from '../schemas'

/**
 * Adiciona um passageiro à viagem — cadastro e venda na mesma tela.
 *
 * É o formulário que o MOTORISTA usa na beira da estrada: campos grandes, o
 * mínimo de digitação e o preço já preenchido com o valor da rota.
 */
export function AddPassengerDialog({
  tripId,
  defaultPrice,
  seatsAvailable,
  trigger,
  variant = 'default',
}: {
  tripId: string
  defaultPrice: number
  seatsAvailable: number
  trigger?: React.ReactNode
  variant?: 'default' | 'driver'
}) {
  const [open, setOpen] = useState(false)
  const isFull = seatsAvailable <= 0

  const { form, submit, isPending } = useActionForm({
    schema: addTripPassengerSchema,
    defaultValues: {
      trip_id: tripId,
      full_name: '',
      phone: '',
      cpf: '',
      city: '',
      address: '',
      price: defaultPrice,
      payment_method: 'pending' as const,
      pickup_point: '',
      notes: '',
    },
    action: addPassengerToTrip,
    successMessage: 'Passageiro adicionado à viagem.',
    onSuccess: () => {
      setOpen(false)
      // Zera só o passageiro: o preço da rota permanece para o próximo.
      form.reset({
        trip_id: tripId,
        full_name: '',
        phone: '',
        cpf: '',
        city: '',
        address: '',
        price: defaultPrice,
        payment_method: 'pending',
        pickup_point: '',
        notes: '',
      })
    },
  })

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button disabled={isFull} size={variant === 'driver' ? 'lg' : 'default'}>
            <UserPlus className="size-4" aria-hidden />
            {isFull ? 'Viagem lotada' : 'Adicionar passageiro'}
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Adicionar passageiro</DialogTitle>
          <DialogDescription>
            {seatsAvailable} {seatsAvailable === 1 ? 'assento livre' : 'assentos livres'}. Se o
            CPF já existir, o cadastro é reaproveitado.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={submit} className="space-y-4">
            <FormField
              control={form.control}
              name="full_name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Nome completo</FormLabel>
                  <FormControl>
                    <Input placeholder="Maria Aparecida Silva" autoFocus {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="phone"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Telefone</FormLabel>
                    <FormControl>
                      <PhoneInput value={field.value ?? ''} onChange={field.onChange} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="city"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Cidade</FormLabel>
                    <FormControl>
                      <Input placeholder="Montes Claros" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="cpf"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    CPF <span className="text-muted-foreground">(opcional)</span>
                  </FormLabel>
                  <FormControl>
                    <CpfInput value={field.value ?? ''} onChange={field.onChange} />
                  </FormControl>
                  <FormDescription>Evita cadastro duplicado do passageiro.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid gap-4 rounded-lg border bg-muted/30 p-3 sm:grid-cols-2">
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
                    <FormLabel>Forma de pagamento</FormLabel>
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
                    <FormDescription className="text-xs">
                      &quot;Pendente&quot; entra como a receber.
                    </FormDescription>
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
                  <FormLabel>
                    Ponto de embarque <span className="text-muted-foreground">(opcional)</span>
                  </FormLabel>
                  <FormControl>
                    <Input
                      placeholder="Rodoviária, posto da BR-135…"
                      {...field}
                      value={field.value ?? ''}
                    />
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
                  <FormLabel>
                    Observações <span className="text-muted-foreground">(opcional)</span>
                  </FormLabel>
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
                onClick={() => setOpen(false)}
                disabled={isPending}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="size-4 animate-spin" aria-hidden />}
                Adicionar
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
