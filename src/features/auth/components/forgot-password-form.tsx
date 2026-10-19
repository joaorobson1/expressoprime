'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2, MailCheck } from 'lucide-react'
import Link from 'next/link'
import { useState, useTransition } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { requestPasswordReset } from '../actions'
import { forgotPasswordSchema, type ForgotPasswordInput } from '../schemas'

export function ForgotPasswordForm() {
  const [isPending, startTransition] = useTransition()
  const [sentTo, setSentTo] = useState<string | null>(null)

  const form = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  })

  function onSubmit(values: ForgotPasswordInput) {
    startTransition(async () => {
      try {
        const result = await requestPasswordReset(values)
        if (!result.ok) return void toast.error(result.error)
        setSentTo(result.data.email)
      } catch {
        toast.error('Sem conexão. Tente de novo quando tiver sinal.')
      }
    })
  }

  if (sentTo) {
    return (
      <div className="space-y-4 rounded-xl border bg-muted/40 p-5 text-sm">
        <MailCheck className="size-6 text-primary" aria-hidden />
        <p>
          Se <strong>{sentTo}</strong> estiver cadastrado, você vai receber um e-mail com o link
          para criar uma nova senha. Confira também a caixa de spam.
        </p>
        <Link href="/login" className="font-medium text-primary hover:underline">
          Voltar para o login
        </Link>
      </div>
    )
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>E-mail</FormLabel>
              <FormControl>
                <Input type="email" inputMode="email" autoComplete="username" autoFocus {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <Button type="submit" className="h-11 w-full text-base" disabled={isPending}>
          {isPending && <Loader2 className="size-4 animate-spin" aria-hidden />}
          Enviar link
        </Button>

        <p className="text-center text-sm">
          <Link href="/login" className="text-muted-foreground hover:text-primary">
            Voltar para o login
          </Link>
        </p>
      </form>
    </Form>
  )
}
