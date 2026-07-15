'use client'

import { Loader2, Plus } from 'lucide-react'
import { useState } from 'react'
import type { Control } from 'react-hook-form'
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
import { DocumentUpload } from '@/components/shared/document-upload'
import { STORAGE_BUCKETS } from '@/core/constants'
import { attachDriverCnh } from '@/features/storage/actions'
import { useActionForm } from '@/hooks/use-action-form'
import { createDriver, updateDriver } from '../actions'
import type { Driver } from '../queries'
import { driverCreateSchema, driverUpdateSchema, type DriverCreateInput } from '../schemas'
import { DriverFields } from './driver-fields'

export function DriverFormDialog({
  driver,
  trigger,
  open: controlledOpen,
  onOpenChange,
}: {
  driver?: Driver
  trigger?: React.ReactNode
  open?: boolean
  onOpenChange?: (open: boolean) => void
}) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false)

  const isControlled = controlledOpen !== undefined
  const open = isControlled ? controlledOpen : uncontrolledOpen
  const setOpen = isControlled ? (onOpenChange ?? (() => {})) : setUncontrolledOpen

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {!isControlled && (
        <DialogTrigger asChild>
          {trigger ?? (
            <Button>
              <Plus className="size-4" aria-hidden />
              Novo motorista
            </Button>
          )}
        </DialogTrigger>
      )}

      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{driver ? 'Editar motorista' : 'Novo motorista'}</DialogTitle>
          <DialogDescription>
            {driver
              ? 'O e-mail de acesso não muda por aqui.'
              : 'O motorista recebe um login próprio e passa a ver somente as viagens dele.'}
          </DialogDescription>
        </DialogHeader>

        {driver ? (
          <EditDriverForm driver={driver} onDone={() => setOpen(false)} />
        ) : (
          <CreateDriverForm onDone={() => setOpen(false)} />
        )}
      </DialogContent>
    </Dialog>
  )
}

/* -------------------------------------------------------------------------- */

function CreateDriverForm({ onDone }: { onDone: () => void }) {
  const { form, submit, isPending } = useActionForm({
    schema: driverCreateSchema,
    defaultValues: {
      full_name: '',
      email: '',
      password: '',
      phone: '',
      cpf: '',
      birth_date: '',
      cnh_number: '',
      cnh_category: '',
      cnh_expires_at: '',
      notes: '',
      is_active: true,
    },
    action: createDriver,
    successMessage: 'Motorista cadastrado. O acesso já está liberado.',
    onSuccess: onDone,
  })

  return (
    <Form {...form}>
      <form onSubmit={submit} className="space-y-4">
        <DriverFields control={form.control} />

        <div className="space-y-4 rounded-lg border bg-muted/30 p-3">
          <p className="text-sm font-medium">Acesso ao aplicativo</p>

          <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
              <FormItem>
                <FormLabel>E-mail de login</FormLabel>
                <FormControl>
                  <Input
                    type="email"
                    inputMode="email"
                    autoComplete="off"
                    placeholder="motorista@expressoprime.com.br"
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="password"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Senha provisória</FormLabel>
                <FormControl>
                  <Input type="text" autoComplete="new-password" {...field} />
                </FormControl>
                <FormDescription>
                  Anote e entregue ao motorista — ele pode trocar depois no perfil.
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <DialogFooter>
          <Button type="submit" disabled={isPending}>
            {isPending && <Loader2 className="size-4 animate-spin" aria-hidden />}
            Cadastrar motorista
          </Button>
        </DialogFooter>
      </form>
    </Form>
  )
}

/* -------------------------------------------------------------------------- */

function EditDriverForm({ driver, onDone }: { driver: Driver; onDone: () => void }) {
  const { form, submit, isPending } = useActionForm({
    schema: driverUpdateSchema,
    defaultValues: {
      id: driver.id,
      full_name: driver.full_name,
      phone: driver.phone ?? '',
      cpf: driver.cpf ?? '',
      birth_date: driver.birth_date ?? '',
      cnh_number: driver.cnh_number ?? '',
      cnh_category: driver.cnh_category ?? '',
      cnh_expires_at: driver.cnh_expires_at ?? '',
      notes: driver.notes ?? '',
      is_active: driver.is_active,
    },
    action: updateDriver,
    successMessage: 'Motorista atualizado.',
    onSuccess: onDone,
  })

  return (
    <Form {...form}>
      <form onSubmit={submit} className="space-y-4">
        {/*
          Os campos base são idênticos nos dois formulários; só os schemas diferem
          (criar exige e-mail e senha). O cast alinha os dois `Control` — os nomes
          de campo compartilhados são os mesmos, garantidos por `driverBase`.
        */}
        <DriverFields control={form.control as unknown as Control<DriverCreateInput>} />

        <div className="border-t pt-4">
          <DocumentUpload
            bucket={STORAGE_BUCKETS.driverDocs}
            // A policy do bucket só libera a pasta cujo nome é o id do motorista:
            // driver-docs/<driver_id>/... — ele nunca vê o documento de outro.
            folder={driver.id}
            currentPath={driver.cnh_file_path}
            label="CNH"
            onUploaded={async (path) => {
              await attachDriverCnh({ id: driver.id, path })
            }}
            onRemoved={async () => {
              await attachDriverCnh({ id: driver.id, path: null })
            }}
          />
        </div>

        <p className="text-sm text-muted-foreground">
          E-mail de acesso: <span className="font-medium text-foreground">{driver.email}</span>
        </p>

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
