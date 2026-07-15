import { PageHeader } from '@/components/shared/page-header'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { USER_ROLE } from '@/core/constants'
import { requireUser } from '@/features/auth/queries'
import { formatPhone } from '@/lib/formatters'

export const metadata = { title: 'Perfil' }

export default async function ProfilePage() {
  const { profile } = await requireUser()

  const fields = [
    { label: 'Nome', value: profile.full_name },
    { label: 'E-mail', value: profile.email },
    { label: 'Telefone', value: formatPhone(profile.phone) },
    { label: 'Perfil de acesso', value: USER_ROLE[profile.role].label },
  ]

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title="Meu perfil" description="Seus dados de acesso." />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Dados cadastrais</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="divide-y">
            {fields.map(({ label, value }) => (
              <div key={label} className="flex items-center justify-between gap-4 py-3">
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd className="truncate text-sm font-medium">{value}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>
    </div>
  )
}
