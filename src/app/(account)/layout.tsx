import { AdminShell, DriverShell } from '@/components/layout/shells'
import { requireUser } from '@/features/auth/queries'

/** Rotas comuns aos dois papéis (ex.: /perfil) — o shell segue quem está logado. */
export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await requireUser()
  const Shell = profile.role === 'admin' ? AdminShell : DriverShell
  return <Shell profile={profile}>{children}</Shell>
}
