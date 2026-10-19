import { AdminShell } from '@/components/layout/shells'
import { requireAdmin } from '@/features/auth/queries'

/**
 * Layout do administrador.
 *
 * `requireAdmin()` roda no servidor a cada navegação e manda o motorista para a
 * área dele. As Server Actions conferem o papel de novo (`action({ role })`):
 * esconder a tela não basta, a escrita também é barrada no servidor.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await requireAdmin()
  return <AdminShell profile={profile}>{children}</AdminShell>
}
