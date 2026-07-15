'use client'

import { Loader2, Plus } from 'lucide-react'
import { useState } from 'react'
import { DocumentUpload } from '@/components/shared/document-upload'
import { CpfInput, PhoneInput } from '@/components/shared/masked-inputs'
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
import { Textarea } from '@/components/ui/textarea'
import { STORAGE_BUCKETS } from '@/core/constants'
import type { ActionResult } from '@/core/result'
import { attachPassengerDocument } from '@/features/storage/actions'
import { useActionForm } from '@/hooks/use-action-form'
import { createPassenger, updatePassenger } from '../actions'
import type { Passenger } from '../queries'
import { passengerSchema, type PassengerInput } from '../schemas'

/**
 * Cadastro e edição de passageiro no mesmo diálogo.
 *
 * Dois componentes separados duplicariam os seis campos e as regras de máscara.
 * A diferença entre criar e editar é só a action e o texto do botão.
 */
export function PassengerFormDialog({
  passenger,
  trigger,
  open: controlledOpen,
  onOpenChange,
}: {
  passenger?: Passenger
  trigger?: React.ReactNode
  /** Modo controlado — usado quando o diálogo é aberto por um item de menu. */
  open?: boolean
  onOpenChange?: (open: boolean) => void
}) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false)

  const isControlled = controlledOpen !== undefined
  const open = isControlled ? controlledOpen : uncontrolledOpen
  const setOpen = isControlled ? (onOpenChange ?? (() => {})) : setUncontrolledOpen

  const isEditing = Boolean(passenger)

  // Anotação explícita: sem ela, o ternário produziria a união
  // `ActionResult<void> | ActionResult<{id}>`, que não unifica sozinha.
  const submitAction = (values: PassengerInput): Promise<ActionResult<unknown>> =>
    isEditing
      ? updatePassenger({ ...values, id: passenger!.id })
      : createPassenger(values)

  const { form, submit, isPending } = useActionForm({
    schema: passengerSchema,
    defaultValues: {
      full_name: passenger?.full_name ?? '',
      phone: passenger?.phone ?? '',
      cpf: passenger?.cpf ?? '',
      city: passenger?.city ?? '',
      address: passenger?.address ?? '',
      notes: passenger?.notes ?? '',
    },
    action: submitAction,
    successMessage: isEditing ? 'Passageiro atualizado.' : 'Passageiro cadastrado.',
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
              Novo passageiro
            </Button>
          )}
        </DialogTrigger>
      )}

      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEditing ? 'Editar passageiro' : 'Novo passageiro'}</DialogTitle>
          <DialogDescription>
            O passageiro fica salvo no cadastro e pode ser reaproveitado em outras viagens.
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
                name="cpf"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      CPF <span className="text-muted-foreground">(opcional)</span>
                    </FormLabel>
                    <FormControl>
                      <CpfInput value={field.value ?? ''} onChange={field.onChange} />
                    </FormControl>
                    <FormDescription>Evita cadastro duplicado.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="city"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Cidade</FormLabel>
                  <FormControl>
                    <Input placeholder="Montes Claros" {...field} value={field.value ?? ''} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="address"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    Endereço <span className="text-muted-foreground">(opcional)</span>
                  </FormLabel>
                  <FormControl>
                    <Input
                      placeholder="Rua, número, bairro"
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
                    <Textarea
                      rows={2}
                      placeholder="Ponto de embarque preferido, necessidades especiais…"
                      {...field}
                      value={field.value ?? ''}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* O upload só aparece na edição: sem o id do passageiro não há
                onde guardar o caminho do arquivo. */}
            {isEditing && (
              <div className="border-t pt-4">
                <DocumentUpload
                  bucket={STORAGE_BUCKETS.passengerDocs}
                  folder={passenger!.id}
                  currentPath={passenger!.document_file_path}
                  label="Documento (RG/CPF)"
                  onUploaded={async (path) => {
                    await attachPassengerDocument({ id: passenger!.id, path })
                  }}
                  onRemoved={async () => {
                    await attachPassengerDocument({ id: passenger!.id, path: null })
                  }}
                />
              </div>
            )}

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
