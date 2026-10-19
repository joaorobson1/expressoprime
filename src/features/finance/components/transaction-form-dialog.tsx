'use client'

import { Loader2, Plus } from 'lucide-react'
import { useState } from 'react'
import { Combobox } from '@/components/shared/combobox'
import { CurrencyInput } from '@/components/shared/masked-inputs'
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
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { ActionResult } from '@/core/result'
import { useActionForm } from '@/hooks/use-action-form'
import { formatDate, todayISO } from '@/lib/formatters'
import { createTransaction, updateTransaction } from '../actions'
import type { Category, TransactionRow } from '../queries'
import { transactionSchema, type TransactionInput } from '../schemas'

export interface TransactionFormOptions {
  categories: Category[]
  trips: { id: string; code: string; route_name: string; departure_at: string }[]
}

export function TransactionFormDialog({
  transaction,
  options,
  trigger,
  open: controlledOpen,
  onOpenChange,
}: {
  transaction?: TransactionRow
  options: TransactionFormOptions
  trigger?: React.ReactNode
  open?: boolean
  onOpenChange?: (open: boolean) => void
}) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false)

  const isControlled = controlledOpen !== undefined
  const open = isControlled ? controlledOpen : uncontrolledOpen
  const setOpen = isControlled ? (onOpenChange ?? (() => {})) : setUncontrolledOpen

  const isEditing = Boolean(transaction)

  const submitAction = (values: TransactionInput): Promise<ActionResult<unknown>> =>
    isEditing
      ? updateTransaction({ ...values, id: transaction!.id })
      : createTransaction(values)

  const { form, submit, isPending } = useActionForm({
    schema: transactionSchema,
    defaultValues: {
      type: transaction?.type ?? ('expense' as const),
      category_id: transaction?.category_id ?? '',
      description: transaction?.description ?? '',
      amount: transaction?.amount ?? 0,
      // Hoje em Brasília: toISOString() já seria "amanhã" depois das 21h.
      occurred_on: transaction?.occurred_on ?? todayISO(),
      payment_method: transaction?.payment_method ?? null,
      trip_id: transaction?.trip_id ?? null,
      is_settled: transaction?.is_settled ?? true,
    },
    action: submitAction,
    successMessage: isEditing ? 'Lançamento atualizado.' : 'Lançamento registrado.',
    onSuccess: () => {
      setOpen(false)
      if (!isEditing) form.reset()
    },
  })

  const type = form.watch('type')

  // As categorias seguem o tipo: escolher "Saída" e ver "Passagens" na lista
  // seria um convite ao erro de classificação. E categorias de sistema
  // ("Passagens") ficam de fora: a receita delas é gerada pela venda — lançá-la
  // à mão contaria em dobro. (O servidor também recusa.)
  const categoryOptions = options.categories
    .filter((c) => c.type === type && !c.is_system)
    .map((c) => ({ value: c.id, label: c.name }))

  const tripOptions = options.trips.map((t) => ({
    value: t.id,
    label: `${t.code} · ${t.route_name}`,
    description: formatDate(t.departure_at),
  }))

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {!isControlled && (
        <DialogTrigger asChild>
          {trigger ?? (
            <Button>
              <Plus className="size-4" aria-hidden />
              Novo lançamento
            </Button>
          )}
        </DialogTrigger>
      )}

      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEditing ? 'Editar lançamento' : 'Novo lançamento'}</DialogTitle>
          <DialogDescription>
            Receita de passagem não se lança aqui — ela é gerada sozinha a partir da viagem.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={submit} className="space-y-4">
            <FormField
              control={form.control}
              name="type"
              render={({ field }) => (
                <FormItem>
                  <Tabs
                    value={field.value}
                    onValueChange={(value) => {
                      field.onChange(value)
                      // A categoria antiga pertence ao outro tipo — limpar evita
                      // salvar uma despesa classificada como receita.
                      form.setValue('category_id', '')
                    }}
                  >
                    <TabsList className="grid w-full grid-cols-2">
                      <TabsTrigger value="expense">Saída</TabsTrigger>
                      <TabsTrigger value="income">Entrada</TabsTrigger>
                    </TabsList>
                  </Tabs>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Descrição</FormLabel>
                  <FormControl>
                    <Input
                      placeholder={
                        type === 'expense'
                          ? 'Abastecimento posto BR-135'
                          : 'Fretamento excursão'
                      }
                      autoFocus
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="amount"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Valor</FormLabel>
                    <FormControl>
                      <CurrencyInput value={field.value ?? 0} onChange={field.onChange} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="occurred_on"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Data</FormLabel>
                    <FormControl>
                      <Input type="date" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="category_id"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Categoria</FormLabel>
                  <FormControl>
                    <Combobox
                      options={categoryOptions}
                      value={field.value}
                      onChange={field.onChange}
                      placeholder="Escolha a categoria"
                      searchPlaceholder="Buscar categoria…"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="trip_id"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    Viagem <span className="text-muted-foreground">(opcional)</span>
                  </FormLabel>
                  <FormControl>
                    <Combobox
                      options={tripOptions}
                      value={field.value}
                      onChange={field.onChange}
                      placeholder="Vincular a uma viagem"
                      searchPlaceholder="Buscar viagem…"
                      emptyMessage="Nenhuma viagem."
                    />
                  </FormControl>
                  <FormDescription>
                    Permite apurar o resultado de cada viagem separadamente.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="is_settled"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3">
                  <div className="space-y-0.5">
                    <FormLabel>Já foi pago</FormLabel>
                    <FormDescription>
                      Desmarque se ainda está a pagar/receber — entra no faturamento, mas não no
                      caixa.
                    </FormDescription>
                  </div>
                  <FormControl>
                    <Switch checked={field.value} onCheckedChange={field.onChange} />
                  </FormControl>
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
                {isEditing ? 'Salvar' : 'Registrar'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
