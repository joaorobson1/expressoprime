'use client'

import { ArrowRight, Loader2, Plus } from 'lucide-react'
import { useState } from 'react'
import { CurrencyInput, NumberInput } from '@/components/shared/masked-inputs'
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
import type { ActionResult } from '@/core/result'
import { useActionForm } from '@/hooks/use-action-form'
import { createRoute, updateRoute } from '../actions'
import type { Route } from '../queries'
import { routeSchema, type RouteInput } from '../schemas'

export function RouteFormDialog({
  route,
  trigger,
  open: controlledOpen,
  onOpenChange,
}: {
  route?: Route
  trigger?: React.ReactNode
  open?: boolean
  onOpenChange?: (open: boolean) => void
}) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false)

  const isControlled = controlledOpen !== undefined
  const open = isControlled ? controlledOpen : uncontrolledOpen
  const setOpen = isControlled ? (onOpenChange ?? (() => {})) : setUncontrolledOpen

  const isEditing = Boolean(route)

  const submitAction = (values: RouteInput): Promise<ActionResult<unknown>> =>
    isEditing ? updateRoute({ ...values, id: route!.id }) : createRoute(values)

  const { form, submit, isPending } = useActionForm({
    schema: routeSchema,
    defaultValues: {
      origin_city: route?.origin_city ?? '',
      origin_state: route?.origin_state ?? '',
      destination_city: route?.destination_city ?? '',
      destination_state: route?.destination_state ?? '',
      distance_km: route?.distance_km ?? null,
      duration_minutes: route?.duration_minutes ?? null,
      default_price: route?.default_price ?? 0,
      is_active: route?.is_active ?? true,
    },
    action: submitAction,
    successMessage: isEditing ? 'Rota atualizada.' : 'Rota cadastrada.',
    onSuccess: () => {
      setOpen(false)
      if (!isEditing) form.reset()
    },
  })

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {!isControlled && (
        <DialogTrigger asChild>
          {trigger ?? (
            <Button>
              <Plus className="size-4" aria-hidden />
              Nova rota
            </Button>
          )}
        </DialogTrigger>
      )}

      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEditing ? 'Editar rota' : 'Nova rota'}</DialogTitle>
          <DialogDescription>
            Ex.: Montes Claros (MG) → Belo Horizonte (MG).
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={submit} className="space-y-4">
            <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
              <FormField
                control={form.control}
                name="origin_city"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Origem</FormLabel>
                    <FormControl>
                      <Input placeholder="Montes Claros" autoFocus {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <ArrowRight className="mb-2.5 size-4 text-muted-foreground" aria-hidden />

              <FormField
                control={form.control}
                name="destination_city"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Destino</FormLabel>
                    <FormControl>
                      <Input placeholder="Belo Horizonte" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
              <FormField
                control={form.control}
                name="origin_state"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>UF de origem</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="MG"
                        maxLength={2}
                        className="uppercase"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <span className="mb-2.5 w-4" aria-hidden />

              <FormField
                control={form.control}
                name="destination_state"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>UF de destino</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="MG"
                        maxLength={2}
                        className="uppercase"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="default_price"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Preço sugerido</FormLabel>
                  <FormControl>
                    <CurrencyInput value={field.value ?? 0} onChange={field.onChange} />
                  </FormControl>
                  <FormDescription>
                    Preenche o valor ao adicionar um passageiro. Alterar depois não muda
                    passagens já vendidas.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="distance_km"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      Distância (km) <span className="text-muted-foreground">(opcional)</span>
                    </FormLabel>
                    <FormControl>
                      <NumberInput
                        inputMode="decimal"
                        step="0.1"
                        placeholder="420"
                        value={field.value}
                        onChange={field.onChange}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="duration_minutes"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      Duração (min) <span className="text-muted-foreground">(opcional)</span>
                    </FormLabel>
                    <FormControl>
                      <NumberInput
                        placeholder="360"
                        value={field.value}
                        onChange={field.onChange}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="is_active"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3">
                  <div className="space-y-0.5">
                    <FormLabel>Rota ativa</FormLabel>
                    <FormDescription>
                      Inativa não aparece na criação de viagens.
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
                {isEditing ? 'Salvar' : 'Cadastrar'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
