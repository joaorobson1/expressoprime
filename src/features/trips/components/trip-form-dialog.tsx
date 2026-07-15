'use client'

import { Loader2, Plus } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import type { Control } from 'react-hook-form'
import { Combobox } from '@/components/shared/combobox'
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
import { ROUTES, TRIP_STATUS_OPTIONS } from '@/core/constants'
import { useActionForm } from '@/hooks/use-action-form'
import { formatCurrency, formatPlate, toDateTimeLocalValue } from '@/lib/formatters'
import { createTrip, updateTrip } from '../actions'
import type { Trip } from '../queries'
import { tripSchema, tripUpdateSchema, type TripInput } from '../schemas'

export interface TripFormOptions {
  routes: { id: string; name: string; default_price: number; origin_state: string; destination_state: string }[]
  vehicles: { id: string; plate: string; brand: string; model: string; capacity: number }[]
  drivers: { id: string; full_name: string; phone: string | null }[]
}

export function TripFormDialog({
  trip,
  options,
  trigger,
  open: controlledOpen,
  onOpenChange,
}: {
  trip?: Trip
  options: TripFormOptions
  trigger?: React.ReactNode
  open?: boolean
  onOpenChange?: (open: boolean) => void
}) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false)
  const router = useRouter()

  const isControlled = controlledOpen !== undefined
  const open = isControlled ? controlledOpen : uncontrolledOpen
  const setOpen = isControlled ? (onOpenChange ?? (() => {})) : setUncontrolledOpen

  const isEditing = Boolean(trip)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {!isControlled && (
        <DialogTrigger asChild>
          {trigger ?? (
            <Button>
              <Plus className="size-4" aria-hidden />
              Nova viagem
            </Button>
          )}
        </DialogTrigger>
      )}

      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEditing ? 'Editar viagem' : 'Nova viagem'}</DialogTitle>
          <DialogDescription>
            {isEditing
              ? 'Trocar o veículo não altera as passagens já vendidas.'
              : 'A lotação do veículo escolhido define quantas passagens poderão ser vendidas.'}
          </DialogDescription>
        </DialogHeader>

        {isEditing ? (
          <EditTripForm trip={trip!} options={options} onDone={() => setOpen(false)} />
        ) : (
          <CreateTripForm
            options={options}
            onDone={(id) => {
              setOpen(false)
              router.push(ROUTES.trip(id))
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

/* -------------------------------------------------------------------------- */

function useTripOptions(options: TripFormOptions) {
  return {
    routeOptions: options.routes.map((r) => ({
      value: r.id,
      label: r.name,
      description: `${r.origin_state} → ${r.destination_state} · ${formatCurrency(r.default_price)}`,
    })),
    vehicleOptions: options.vehicles.map((v) => ({
      value: v.id,
      label: `${formatPlate(v.plate)} · ${v.brand} ${v.model}`,
      description: `${v.capacity} lugares`,
    })),
    driverOptions: options.drivers.map((d) => ({
      value: d.id,
      label: d.full_name,
      description: d.phone ?? undefined,
    })),
  }
}

function CreateTripForm({
  options,
  onDone,
}: {
  options: TripFormOptions
  onDone: (id: string) => void
}) {
  const { routeOptions, vehicleOptions, driverOptions } = useTripOptions(options)

  const { form, submit, isPending } = useActionForm({
    schema: tripSchema,
    defaultValues: {
      route_id: '',
      vehicle_id: '',
      driver_id: '',
      departure_at: '',
      notes: '',
    },
    action: createTrip,
    successMessage: 'Viagem criada.',
    onSuccess: (data) => onDone(data.id),
  })

  return (
    <Form {...form}>
      <form onSubmit={submit} className="space-y-4">
        <TripFields
          control={form.control}
          routeOptions={routeOptions}
          vehicleOptions={vehicleOptions}
          driverOptions={driverOptions}
        />

        <DialogFooter>
          <Button type="submit" disabled={isPending}>
            {isPending && <Loader2 className="size-4 animate-spin" aria-hidden />}
            Criar viagem
          </Button>
        </DialogFooter>
      </form>
    </Form>
  )
}

function EditTripForm({
  trip,
  options,
  onDone,
}: {
  trip: Trip
  options: TripFormOptions
  onDone: () => void
}) {
  const { routeOptions, vehicleOptions, driverOptions } = useTripOptions(options)

  const { form, submit, isPending } = useActionForm({
    schema: tripUpdateSchema,
    defaultValues: {
      id: trip.id,
      route_id: trip.route_id,
      vehicle_id: trip.vehicle_id,
      driver_id: trip.driver_id,
      departure_at: toDateTimeLocalValue(trip.departure_at),
      status: trip.status,
      notes: trip.notes ?? '',
    },
    action: updateTrip,
    successMessage: 'Viagem atualizada.',
    onSuccess: onDone,
  })

  return (
    <Form {...form}>
      <form onSubmit={submit} className="space-y-4">
        {/* Cast: `tripUpdateSchema` só acrescenta `id` e `status` a `tripSchema` —
            os campos que o TripFields controla são idênticos nos dois. */}
        <TripFields
          control={form.control as unknown as Control<TripInput>}
          routeOptions={routeOptions}
          vehicleOptions={vehicleOptions}
          driverOptions={driverOptions}
        />

        <FormField
          control={form.control}
          name="status"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Status</FormLabel>
              <Select onValueChange={field.onChange} value={field.value}>
                <FormControl>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {TRIP_STATUS_OPTIONS.map((o) => (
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

        <DialogFooter>
          <Button type="submit" disabled={isPending}>
            {isPending && <Loader2 className="size-4 animate-spin" aria-hidden />}
            Salvar
          </Button>
        </DialogFooter>
      </form>
    </Form>
  )
}

/* -------------------------------------------------------------------------- */

/**
 * Os quatro campos comuns a criar e editar.
 *
 * `tripUpdateSchema` estende `tripSchema` (só acrescenta `id` e `status`), então
 * os nomes de campo são exatamente os mesmos — daí o cast no formulário de
 * edição ser seguro.
 */
function TripFields({
  control,
  routeOptions,
  vehicleOptions,
  driverOptions,
}: {
  control: Control<TripInput>
  routeOptions: { value: string; label: string; description?: string }[]
  vehicleOptions: { value: string; label: string; description?: string }[]
  driverOptions: { value: string; label: string; description?: string }[]
}) {
  return (
    <>
      <FormField
        control={control}
        name="route_id"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Rota</FormLabel>
            <FormControl>
              <Combobox
                options={routeOptions}
                value={field.value}
                onChange={field.onChange}
                placeholder="Escolha a rota"
                searchPlaceholder="Buscar cidade…"
                emptyMessage="Nenhuma rota ativa. Cadastre uma primeiro."
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={control}
        name="departure_at"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Partida</FormLabel>
            <FormControl>
              <Input type="datetime-local" {...field} />
            </FormControl>
            <FormDescription>Data e hora de saída.</FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          control={control}
          name="vehicle_id"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Veículo</FormLabel>
              <FormControl>
                <Combobox
                  options={vehicleOptions}
                  value={field.value}
                  onChange={field.onChange}
                  placeholder="Escolha o veículo"
                  searchPlaceholder="Buscar placa…"
                  emptyMessage="Nenhum veículo ativo."
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={control}
          name="driver_id"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Motorista</FormLabel>
              <FormControl>
                <Combobox
                  options={driverOptions}
                  value={field.value}
                  onChange={field.onChange}
                  placeholder="Escolha o motorista"
                  searchPlaceholder="Buscar nome…"
                  emptyMessage="Nenhum motorista ativo."
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>

      <FormField
        control={control}
        name="notes"
        render={({ field }) => (
          <FormItem>
            <FormLabel>
              Observações <span className="text-muted-foreground">(opcional)</span>
            </FormLabel>
            <FormControl>
              <Textarea
                rows={2}
                placeholder="Pontos de parada, instruções ao motorista…"
                {...field}
                value={field.value ?? ''}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </>
  )
}
