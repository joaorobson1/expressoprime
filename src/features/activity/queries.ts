import 'server-only'

import { desc, eq } from 'drizzle-orm'
import { db } from '@/db'
import { activityLogs, profiles } from '@/db/schema'
import type { Tables } from '@/types/database.types'

export interface ActivityEntry extends Tables<'activity_logs'> {
  actor_name: string
}

/** Nomes legíveis das tabelas — "trip_passengers" não diz nada a um humano. */
export const TABLE_LABELS: Record<string, string> = {
  passengers: 'Passageiro',
  drivers: 'Motorista',
  vehicles: 'Veículo',
  routes: 'Rota',
  trips: 'Viagem',
  trip_passengers: 'Passagem',
  transactions: 'Lançamento',
}

export const ACTION_LABELS: Record<string, string> = {
  INSERT: 'criou',
  UPDATE: 'alterou',
  DELETE: 'excluiu',
}

export async function listActivity(limit = 50): Promise<ActivityEntry[]> {
  // Left join: entradas sem autor (triggers do sistema) ou com perfil removido
  // continuam aparecendo.
  const rows = await db
    .select({ entry: activityLogs, profile_name: profiles.full_name })
    .from(activityLogs)
    .leftJoin(profiles, eq(profiles.id, activityLogs.actor_id))
    .orderBy(desc(activityLogs.created_at), desc(activityLogs.id))
    .limit(limit)

  return rows.map(({ entry, profile_name }) => ({
    ...entry,
    actor_name: entry.actor_id ? (profile_name ?? 'Usuário removido') : 'Sistema',
  }))
}

/**
 * Descreve a mudança em uma frase.
 *
 * O JSONB cru (`old_data`/`new_data`) é ilegível para o dono da empresa. Aqui
 * comparamos os dois e dizemos apenas O QUE mudou.
 */
export function describeChange(entry: ActivityEntry): string {
  const entity = TABLE_LABELS[entry.table_name] ?? entry.table_name

  if (entry.action === 'INSERT') return `${entity} criado`
  if (entry.action === 'DELETE') return `${entity} excluído`

  const before = (entry.old_data ?? {}) as Record<string, unknown>
  const after = (entry.new_data ?? {}) as Record<string, unknown>

  const ignored = new Set(['updated_at', 'created_at', 'id'])

  const changed = Object.keys(after).filter(
    (key) => !ignored.has(key) && JSON.stringify(before[key]) !== JSON.stringify(after[key]),
  )

  if (changed.length === 0) return `${entity} alterado`

  const FIELD_LABELS: Record<string, string> = {
    full_name: 'nome',
    phone: 'telefone',
    price: 'valor',
    payment_method: 'pagamento',
    boarding_status: 'embarque',
    status: 'status',
    departure_at: 'partida',
    driver_id: 'motorista',
    vehicle_id: 'veículo',
    route_id: 'rota',
    amount: 'valor',
    deleted_at: 'exclusão',
    is_active: 'situação',
  }

  const fields = changed.slice(0, 3).map((key) => FIELD_LABELS[key] ?? key)
  const extra = changed.length > 3 ? ` e mais ${changed.length - 3}` : ''

  return `${entity}: ${fields.join(', ')}${extra}`
}
