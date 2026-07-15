'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useTransition } from 'react'
import {
  useForm,
  type DefaultValues,
  type FieldValues,
  type Path,
  type Resolver,
  type UseFormReturn,
} from 'react-hook-form'
import { toast } from 'sonner'
import type { z } from 'zod'
import type { ActionResult } from '@/core/result'

/**
 * Formulário + Server Action, com um único ponto de verdade para a validação.
 *
 * Resolve de uma vez os quatro passos que todo formulário repete:
 *   1. validar no cliente com o MESMO schema Zod da action;
 *   2. enviar dentro de uma transition (o botão sabe que está pendente);
 *   3. devolver os `fieldErrors` do servidor para os campos certos — é assim
 *      que "CPF já cadastrado" aparece embaixo do CPF, e não num toast solto;
 *   4. avisar com toast e executar o `onSuccess`.
 */
export function useActionForm<
  // O input do schema PRECISA ser um objeto (FieldValues): é ele que o
  // React Hook Form usa como shape dos campos.
  TSchema extends z.ZodType<unknown, FieldValues>,
  TResult,
>({
  schema,
  defaultValues,
  action,
  successMessage,
  onSuccess,
}: {
  schema: TSchema
  defaultValues: DefaultValues<z.input<TSchema>>
  action: (input: z.input<TSchema>) => Promise<ActionResult<TResult>>
  successMessage: string
  onSuccess?: (data: TResult) => void
}): {
  form: UseFormReturn<z.input<TSchema>, unknown, z.output<TSchema>>
  submit: (event?: React.BaseSyntheticEvent) => Promise<void>
  isPending: boolean
} {
  const [isPending, startTransition] = useTransition()

  const form = useForm<z.input<TSchema>, unknown, z.output<TSchema>>({
    resolver: zodResolver(schema) as Resolver<z.input<TSchema>, unknown, z.output<TSchema>>,
    defaultValues,
  })

  const submit = form.handleSubmit((values) => {
    startTransition(async () => {
      const result = await action(values as z.input<TSchema>)

      if (result.ok) {
        toast.success(successMessage)
        onSuccess?.(result.data)
        return
      }

      // Erro por campo (ex.: CPF duplicado) volta para o próprio campo.
      if (result.fieldErrors) {
        for (const [field, messages] of Object.entries(result.fieldErrors)) {
          if (messages?.[0]) {
            form.setError(field as Path<z.input<TSchema>>, { message: messages[0] })
          }
        }
      }

      toast.error(result.error)
    })
  })

  return { form, submit, isPending }
}
