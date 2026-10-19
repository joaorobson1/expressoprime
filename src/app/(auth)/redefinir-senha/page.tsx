import { Logo } from '@/components/brand/logo'
import { ResetPasswordForm } from '@/features/auth/components/reset-password-form'

export const metadata = { title: 'Nova senha' }

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { token } = await searchParams
  const value = Array.isArray(token) ? token[0] : token

  return (
    <main className="flex min-h-dvh items-center justify-center px-6 py-12">
      <div className="w-full max-w-sm space-y-8">
        <div className="space-y-6">
          <Logo size="md" />
          <div className="space-y-1.5">
            <h1 className="text-2xl font-semibold tracking-tight">Criar nova senha</h1>
            <p className="text-sm text-muted-foreground">Use ao menos 8 caracteres.</p>
          </div>
        </div>
        <ResetPasswordForm token={value ?? null} />
      </div>
    </main>
  )
}
