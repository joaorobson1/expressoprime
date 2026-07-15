import { AdminShell } from '@/components/layout/shells'
import { requireAdmin } from '@/features/auth/queries'

/**
 * Layout do administrador.
 *
 * `requireAdmin()` roda no servidor a cada navegação. O middleware barra o
 * motorista antes; a RLS barra depois, no banco. Nenhuma das três camadas
 * sozinha é suficiente — juntas, não há brecha.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await requireAdmin()
  return <AdminShell profile={profile}>{children}</AdminShell>
}
