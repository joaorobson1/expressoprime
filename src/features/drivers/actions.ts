'use server'

import { revalidatePath } from 'next/cache'
import { action } from '@/core/action'
import { ROUTES } from '@/core/constants'
import { AppError, NotFoundError } from '@/core/errors'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import {
  driverCreateSchema,
  driverDeleteSchema,
  driverResetPasswordSchema,
  driverUpdateSchema,
} from './schemas'

/**
 * Cadastrar um motorista cria um USUÁRIO no Supabase Auth.
 *
 * São duas escritas em sistemas diferentes (auth.users e public.drivers) e não
 * existe transação entre elas. Se a segunda falhar, desfazemos a primeira —
 * senão sobraria um login órfão, capaz de entrar no app sem cadastro de motorista.
 *
 * O papel vai em `app_metadata`, não em `user_metadata`: só a service_role
 * escreve ali. Em `user_metadata`, o próprio motorista poderia se promover a
 * admin chamando `updateUser()` do navegador.
 */
export const createDriver = action({
  role: 'admin',
  schema: driverCreateSchema,
  handler: async ({ email, password, full_name, phone, ...driverData }) => {
    const admin = createAdminClient()

    const { data: created, error: authError } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      app_metadata: { role: 'driver' },
      user_metadata: { full_name, phone },
    })

    if (authError) {
      if (authError.message.toLowerCase().includes('already')) {
        throw new AppError('Já existe um usuário com este e-mail.')
      }
      throw new AppError('Não foi possível criar o acesso do motorista.')
    }

    const userId = created.user.id

    // O trigger on_auth_user_created já criou o profile a partir do metadata.
    const { error: driverError } = await admin.from('drivers').insert({
      profile_id: userId,
      ...driverData,
    })

    if (driverError) {
      await admin.auth.admin.deleteUser(userId) // compensação
      throw driverError
    }

    revalidatePath(ROUTES.drivers)
  },
})

export const updateDriver = action({
  role: 'admin',
  schema: driverUpdateSchema,
  handler: async ({ id, full_name, phone, ...driverData }) => {
    const supabase = await createClient()

    const { data: driver, error: fetchError } = await supabase
      .from('drivers')
      .select('profile_id')
      .eq('id', id)
      .is('deleted_at', null)
      .maybeSingle()

    if (fetchError) throw fetchError
    if (!driver) throw new NotFoundError('Motorista')

    const { error: driverError } = await supabase
      .from('drivers')
      .update(driverData)
      .eq('id', id)

    if (driverError) throw driverError

    // Nome e telefone moram no profile — a mesma tela edita as duas tabelas.
    const { error: profileError } = await supabase
      .from('profiles')
      .update({ full_name, phone, is_active: driverData.is_active })
      .eq('id', driver.profile_id)

    if (profileError) throw profileError

    revalidatePath(ROUTES.drivers)
  },
})

/**
 * Exclusão lógica + revogação do acesso.
 *
 * Só marcar `deleted_at` deixaria o motorista continuar entrando no app.
 * Desativar o profile é o que efetivamente corta o login (`getSessionUser`
 * recusa perfil inativo).
 */
export const deleteDriver = action({
  role: 'admin',
  schema: driverDeleteSchema,
  handler: async ({ id }) => {
    const supabase = await createClient()

    const { count } = await supabase
      .from('trips')
      .select('id', { count: 'exact', head: true })
      .eq('driver_id', id)
      .is('deleted_at', null)
      .in('status', ['scheduled', 'boarding', 'in_progress'])

    if (count && count > 0) {
      throw new AppError(
        `Este motorista tem ${count} viagem(ns) ainda não finalizada(s). Reatribua antes de excluir.`,
      )
    }

    const { data: driver, error } = await supabase
      .from('drivers')
      .update({ deleted_at: new Date().toISOString(), is_active: false })
      .eq('id', id)
      .is('deleted_at', null)
      .select('profile_id')
      .maybeSingle()

    if (error) throw error
    if (!driver) throw new NotFoundError('Motorista')

    await supabase.from('profiles').update({ is_active: false }).eq('id', driver.profile_id)

    revalidatePath(ROUTES.drivers)
  },
})

/** Motorista esqueceu a senha e não tem e-mail acessível — caso comum na estrada. */
export const resetDriverPassword = action({
  role: 'admin',
  schema: driverResetPasswordSchema,
  handler: async ({ id, password }) => {
    const supabase = await createClient()

    const { data: driver } = await supabase
      .from('drivers')
      .select('profile_id')
      .eq('id', id)
      .is('deleted_at', null)
      .maybeSingle()

    if (!driver) throw new NotFoundError('Motorista')

    const admin = createAdminClient()
    const { error } = await admin.auth.admin.updateUserById(driver.profile_id, { password })

    if (error) throw new AppError('Não foi possível redefinir a senha.')
  },
})
