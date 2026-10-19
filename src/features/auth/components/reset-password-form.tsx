'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2 } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useTransition } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { resetPasswordWithToken } from '../actions'
import { setNewPasswordSchema, type SetNewPasswordInput } from '../schemas'

export function ResetPasswordForm({ token }: { token: string | null }) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  const form = useForm<SetNewPasswordInput>({
    resolver: zodResolver(setNewPasswordSchema),
    defaultValues: { token: token ?? '', password: '', confirmPassword: '' },
  })

  if (!token) {
    return (
      <div className="space-y-3 text-sm">
        <p>Este link é inválido ou está incompleto.</p>
        <Link href="/recuperar-senha" className="font-medium text-primary hover:underline">
          Pedir um novo link
        </Link>
      </div>
    )
  }

  function onSubmit(values: SetNewPasswordInput) {
    startTransition(async () => {
      try {
        const result = await resetPasswordWithToken(values)
        if (!result.ok) return void toast.error(result.error)
        toast.success('Senha alterada. Entre com a nova senha.')
        router.replace('/login')
      } catch {
        toast.error('Sem conexão. Tente de novo quando tiver sinal.')
      }
    })
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
        <FormField
          control={form.control}
          name="password"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Nova senha</FormLabel>
              <FormControl>
                <Input type="password" autoComplete="new-password" autoFocus {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="confirmPassword"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Repita a nova senha</FormLabel>
              <FormControl>
                <Input type="password" autoComplete="new-password" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <Button type="submit" className="h-11 w-full text-base" disabled={isPending}>
          {isPending && <Loader2 className="size-4 animate-spin" aria-hidden />}
          Salvar nova senha
        </Button>
      </form>
    </Form>
  )
}
