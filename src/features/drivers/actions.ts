'use server'

import { and, count, eq, inArray, isNull, sql } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { action } from '@/core/action'
import { ROUTES } from '@/core/constants'
import { AppError, NotFoundError } from '@/core/errors'
import { db, withUser } from '@/db'
import { drivers, profiles, trips } from '@/db/schema'
import { auth } from '@/lib/auth/server'
import {
  driverCreateSchema,
  driverDeleteSchema,
  driverResetPasswordSchema,
  driverUpdateSchema,
} from './schemas'

/* -------------------------------------------------------------------------- */
/*                           Neon Auth (admin plugin)                          */
/* -------------------------------------------------------------------------- */

/** Erro devolvido pelos métodos do Neon Auth (`{ data, error }`, sem lançar). */
interface AuthApiError {
  message?: string
  code?: string
  status?: number
}

type AuthResult<T> = { data: T | null; error: AuthApiError | null }

/** Desembrulha `{ data, error }`; o erro cru vai para o log, ao usuário vai `message`. */
async function authCall<T>(call: Promise<AuthResult<T>>, message: string): Promise<T> {
  const { data, error } = await call
  if (error || !data) {
    console.error('[neon-auth]', error)
    throw new AppError(message)
  }
  return data
}

const isDuplicateEmail = (error: AuthApiError) =>
  /USER_ALREADY_EXISTS/i.test(error.code ?? '') || /already|exist/i.test(error.message ?? '')

/**
 * Corta o acesso de verdade: bane o usuário no Auth (não consegue mais entrar)
 * e derruba as sessões abertas. `getSessionUser` já recusa perfil inativo; isto
 * fecha a porta também na camada de identidade.
 */
async function blockLogin(authUserId: string) {
  await authCall(
    auth.admin.banUser({ userId: authUserId, banReason: 'Motorista desativado no Expresso Prime' }),
    'O cadastro foi desativado, mas não foi possível bloquear o login. Tente novamente.',
  )
  await authCall(
    auth.admin.revokeUserSessions({ userId: authUserId }),
    'O cadastro foi desativado, mas não foi possível encerrar as sessões abertas. Tente novamente.',
  )
}

async function allowLogin(authUserId: string) {
  await authCall(
    auth.admin.unbanUser({ userId: authUserId }),
    'O cadastro foi reativado, mas não foi possível liberar o login. Tente salvar novamente.',
  )
}

/** Perfil + id no Auth de um motorista não excluído. */
async function findDriverAccount(id: string) {
  const [row] = await db
    .select({ profileId: profiles.id, authUserId: profiles.auth_user_id })
    .from(drivers)
    .innerJoin(profiles, eq(profiles.id, drivers.profile_id))
    .where(and(eq(drivers.id, id), isNull(drivers.deleted_at)))
    .limit(1)

  if (!row) throw new NotFoundError('Motorista')
  return row
}

/* -------------------------------------------------------------------------- */
/*                                   Actions                                   */
/* -------------------------------------------------------------------------- */

/**
 * Cadastrar um motorista cria um USUÁRIO no Neon Auth.
 *
 * São duas escritas em sistemas diferentes (Neon Auth e o nosso banco) e não
 * existe transação entre elas. Se a segunda falhar, desfazemos a primeira —
 * senão sobraria um login órfão.
 *
 * No Auth o usuário é sempre `role: 'user'`: o papel no app vive SÓ em
 * `profiles.role`, que nunca é escrito pelo próprio usuário.
 */
export const createDriver = action({
  role: 'admin',
  schema: driverCreateSchema,
  handler: async ({ email, password, full_name, phone, ...driverData }, { user }) => {
    // Checagem antecipada: evita criar (e desfazer) um usuário no Auth à toa.
    const [existing] = await db
      .select({ id: profiles.id })
      .from(profiles)
      .where(eq(profiles.email, email))
      .limit(1)
    if (existing) throw new AppError('Já existe um usuário com este e-mail.')

    const { data: created, error: authError } = await auth.admin.createUser({
      email,
      password,
      name: full_name,
      role: 'user',
    })

    if (authError || !created) {
      if (authError && isDuplicateEmail(authError)) {
        throw new AppError('Já existe um usuário com este e-mail.')
      }
      console.error('[neon-auth] createUser', authError)
      throw new AppError('Não foi possível criar o acesso do motorista.')
    }

    const authUserId = created.user.id

    try {
      await withUser(user.id, async (tx) => {
        const [profile] = await tx
          .insert(profiles)
          .values({
            auth_user_id: authUserId,
            role: 'driver',
            full_name,
            email,
            phone,
            is_active: driverData.is_active,
          })
          .returning({ id: profiles.id })

        await tx.insert(drivers).values({ profile_id: profile.id, ...driverData })
      })
    } catch (error) {
      // Compensação: sem cadastro no banco, o login não pode continuar existindo.
      try {
        const { error: removeError } = await auth.admin.removeUser({ userId: authUserId })
        if (removeError) console.error('[neon-auth] removeUser (compensação)', removeError)
      } catch (removeError) {
        console.error('[neon-auth] removeUser (compensação)', removeError)
      }
      throw error
    }

    // Cadastrado já inativo: o login nasce bloqueado.
    if (!driverData.is_active) await blockLogin(authUserId)

    revalidatePath(ROUTES.drivers)
  },
})

export const updateDriver = action({
  role: 'admin',
  schema: driverUpdateSchema,
  handler: async ({ id, full_name, phone, ...driverData }, { user }) => {
    const account = await findDriverAccount(id)

    await withUser(user.id, async (tx) => {
      await tx
        .update(drivers)
        .set(driverData)
        .where(and(eq(drivers.id, id), isNull(drivers.deleted_at)))

      // Nome e telefone moram no profile — a mesma tela edita as duas tabelas.
      await tx
        .update(profiles)
        .set({ full_name, phone, is_active: driverData.is_active })
        .where(eq(profiles.id, account.profileId))
    })

    // Sincroniza sempre (as chamadas são idempotentes): se uma tentativa
    // anterior falhou no Auth, salvar de novo corrige.
    if (driverData.is_active) await allowLogin(account.authUserId)
    else await blockLogin(account.authUserId)

    revalidatePath(ROUTES.drivers)
  },
})

/**
 * Exclusão lógica + revogação do acesso.
 *
 * Só marcar `deleted_at` deixaria o motorista continuar entrando no app.
 * Desativamos o profile (`getSessionUser` recusa perfil inativo) e banimos o
 * usuário no Auth, derrubando as sessões abertas.
 */
export const deleteDriver = action({
  role: 'admin',
  schema: driverDeleteSchema,
  handler: async ({ id }, { user }) => {
    const authUserId = await withUser(user.id, async (tx) => {
      const [{ open }] = await tx
        .select({ open: count() })
        .from(trips)
        .where(
          and(
            eq(trips.driver_id, id),
            isNull(trips.deleted_at),
            inArray(trips.status, ['scheduled', 'boarding', 'in_progress']),
          ),
        )

      if (open > 0) {
        throw new AppError(
          `Este motorista tem ${open} viagem(ns) ainda não finalizada(s). Reatribua antes de excluir.`,
        )
      }

      const [driver] = await tx
        .update(drivers)
        .set({ deleted_at: sql`now()`, is_active: false })
        .where(and(eq(drivers.id, id), isNull(drivers.deleted_at)))
        .returning({ profileId: drivers.profile_id })

      if (!driver) throw new NotFoundError('Motorista')

      const [profile] = await tx
        .update(profiles)
        .set({ is_active: false })
        .where(eq(profiles.id, driver.profileId))
        .returning({ authUserId: profiles.auth_user_id })

      return profile.authUserId
    })

    await blockLogin(authUserId)

    revalidatePath(ROUTES.drivers)
  },
})

/** Motorista esqueceu a senha e não tem e-mail acessível — caso comum na estrada. */
export const resetDriverPassword = action({
  role: 'admin',
  schema: driverResetPasswordSchema,
  handler: async ({ id, password }) => {
    const { authUserId } = await findDriverAccount(id)

    await authCall(
      auth.admin.setUserPassword({ userId: authUserId, newPassword: password }),
      'Não foi possível redefinir a senha.',
    )
  },
})
