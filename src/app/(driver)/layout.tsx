import { DriverShell } from '@/components/layout/shells'
import { requireRole } from '@/features/auth/queries'

/** Layout do motorista: mobile-first, navegação na barra inferior. */
export default async function DriverLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await requireRole('driver')
  return <DriverShell profile={profile}>{children}</DriverShell>
}
