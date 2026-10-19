import { redirect } from 'next/navigation'
import { getSessionUser, homeFor } from '@/features/auth/queries'

/** "/" leva cada papel à sua home: /dashboard (admin) ou /motorista. */
export default async function RootPage() {
  const user = await getSessionUser()
  redirect(user ? homeFor(user.profile.role) : '/login')
}
