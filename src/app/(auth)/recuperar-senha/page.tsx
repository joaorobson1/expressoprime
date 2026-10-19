import { Logo } from '@/components/brand/logo'
import { ForgotPasswordForm } from '@/features/auth/components/forgot-password-form'

export const metadata = { title: 'Recuperar senha' }

export default function ForgotPasswordPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-6 py-12">
      <div className="w-full max-w-sm space-y-8">
        <div className="space-y-6">
          <Logo size="md" />
          <div className="space-y-1.5">
            <h1 className="text-2xl font-semibold tracking-tight">Esqueceu a senha?</h1>
            <p className="text-sm text-muted-foreground">
              Informe seu e-mail e enviaremos um link para criar uma nova.
            </p>
          </div>
        </div>
        <ForgotPasswordForm />
      </div>
    </main>
  )
}
