import { Bus, ShieldCheck, WifiOff } from 'lucide-react'
import { redirect } from 'next/navigation'
import { Suspense } from 'react'
import { getSessionUser, homeFor } from '@/features/auth/queries'
import { Logo } from '@/components/brand/logo'
import { Skeleton } from '@/components/ui/skeleton'
import { ClearOfflineData } from '@/features/auth/components/clear-offline-data'
import { LoginForm } from '@/features/auth/components/login-form'

export const metadata = { title: 'Entrar' }

const HIGHLIGHTS = [
  { icon: Bus, title: 'Viagens e embarque', text: 'Lista de passageiros e check-in em tempo real.' },
  { icon: WifiOff, title: 'Funciona sem sinal', text: 'O check-in é salvo e sincronizado depois.' },
  { icon: ShieldCheck, title: 'Cada um vê o que é seu', text: 'O motorista acessa apenas as próprias viagens.' },
]

export default async function LoginPage() {
  // Já logado: vai direto para a home do seu papel.
  const user = await getSessionUser()
  if (user) redirect(homeFor(user.profile.role))

  return (
    <main className="grid min-h-dvh lg:grid-cols-2">
      {/* Painel de marca — escondido no celular, onde o motorista quer só o login. */}
      <section className="relative hidden overflow-hidden bg-primary p-12 text-primary-foreground lg:flex lg:flex-col lg:justify-between">
        <div
          className="pointer-events-none absolute inset-0 opacity-30"
          style={{
            backgroundImage:
              'radial-gradient(circle at 20% 20%, rgba(255,255,255,.35), transparent 45%), radial-gradient(circle at 80% 70%, rgba(255,255,255,.2), transparent 40%)',
          }}
          aria-hidden
        />

        <Logo size="lg" className="relative [&_span]:text-primary-foreground" />

        <div className="relative space-y-8">
          <h1 className="max-w-md text-4xl font-semibold leading-tight tracking-tight text-balance">
            A operação da sua frota, do embarque ao caixa.
          </h1>

          <ul className="space-y-5">
            {HIGHLIGHTS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-3.5">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white/15 backdrop-blur">
                  <Icon className="size-4.5" aria-hidden />
                </div>
                <div className="space-y-0.5">
                  <p className="text-sm font-medium">{title}</p>
                  <p className="text-sm text-primary-foreground/70">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-primary-foreground/60">
          © {new Date().getFullYear()} Expresso Prime · Transporte de passageiros
        </p>
      </section>

      {/* Formulário */}
      <section className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm space-y-8">
          <div className="space-y-6">
            <Logo size="md" className="lg:hidden" />
            <div className="space-y-1.5">
              <h2 className="text-2xl font-semibold tracking-tight">Entrar na conta</h2>
              <p className="text-sm text-muted-foreground">
                Use o e-mail cadastrado pela administração.
              </p>
            </div>
          </div>

          <ClearOfflineData />
          <Suspense fallback={<Skeleton className="h-64 w-full" />}>
            <LoginForm />
          </Suspense>

          <p className="text-center text-xs text-muted-foreground">
            Problemas para acessar? Fale com a administração.
          </p>
        </div>
      </section>
    </main>
  )
}
