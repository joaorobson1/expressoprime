import { History } from 'lucide-react'
import { EmptyState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  ACTION_LABELS,
  describeChange,
  listActivity,
} from '@/features/activity/queries'
import { CategoryManager } from '@/features/finance/components/category-manager'
import { listCategories } from '@/features/finance/queries'
import { formatDateTime, formatTimeAgo } from '@/lib/formatters'

export const metadata = { title: 'Configurações' }

export default async function SettingsPage() {
  const [categories, activity] = await Promise.all([listCategories(), listActivity(80)])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Configurações"
        description="Categorias financeiras e histórico de alterações do sistema."
      />

      <Tabs defaultValue="categories">
        <TabsList>
          <TabsTrigger value="categories">Categorias</TabsTrigger>
          <TabsTrigger value="activity">Histórico</TabsTrigger>
        </TabsList>

        <TabsContent value="categories" className="mt-6">
          <CategoryManager categories={categories} />
        </TabsContent>

        <TabsContent value="activity" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Histórico de alterações</CardTitle>
              <p className="text-sm text-muted-foreground">
                Registrado automaticamente pelo banco — toda criação, edição e exclusão,
                com autor e horário.
              </p>
            </CardHeader>

            <CardContent>
              {activity.length === 0 ? (
                <EmptyState
                  icon={History}
                  title="Nenhuma alteração registrada"
                  description="As ações feitas no sistema aparecem aqui."
                />
              ) : (
                <ul className="divide-y">
                  {activity.map((entry) => (
                    <li key={entry.id} className="flex items-start gap-3 py-3">
                      <Badge
                        variant="outline"
                        className={
                          entry.action === 'DELETE'
                            ? 'shrink-0 border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-300'
                            : entry.action === 'INSERT'
                              ? 'shrink-0 border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-300'
                              : 'shrink-0'
                        }
                      >
                        {ACTION_LABELS[entry.action]}
                      </Badge>

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          {describeChange(entry)}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {entry.actor_name} · {formatTimeAgo(entry.created_at)}
                        </p>
                      </div>

                      <span className="tabular shrink-0 text-xs text-muted-foreground">
                        {formatDateTime(entry.created_at)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
