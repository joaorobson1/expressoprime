'use server'

import { revalidatePath } from 'next/cache'
import { action } from '@/core/action'
import { ROUTES } from '@/core/constants'
import { AppError, NotFoundError } from '@/core/errors'
import { createClient } from '@/lib/supabase/server'
import {
  categoryDeleteSchema,
  categorySchema,
  categoryUpdateSchema,
  transactionDeleteSchema,
  transactionSchema,
  transactionUpdateSchema,
} from './schemas'

/**
 * Receita de passagem NÃO se lança à mão.
 *
 * Ela é gerada pelo trigger `sync_ticket_revenue` a partir de `trip_passengers`
 * e fica marcada com `is_auto`. Permitir editar ou excluir essas linhas
 * dessincronizaria o financeiro da lista de embarque — e ninguém entenderia por
 * que o faturamento não bate com as passagens vendidas.
 */
async function assertNotAuto(id: string) {
  const supabase = await createClient()

  const { data } = await supabase
    .from('transactions')
    .select('is_auto')
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle()

  if (!data) throw new NotFoundError('Lançamento')

  if (data.is_auto) {
    throw new AppError(
      'Este lançamento vem de uma passagem vendida. Altere o valor pela viagem — o financeiro acompanha sozinho.',
    )
  }
}

function revalidateFinance() {
  revalidatePath(ROUTES.finance)
  revalidatePath(ROUTES.dashboard)
  revalidatePath(ROUTES.reports)
}

/* -------------------------------------------------------------------------- */
/*                                 Lançamentos                                 */
/* -------------------------------------------------------------------------- */

export const createTransaction = action({
  role: 'admin',
  schema: transactionSchema,
  handler: async (input, { user }) => {
    const supabase = await createClient()

    const { error } = await supabase
      .from('transactions')
      .insert({ ...input, created_by: user.id })

    if (error) throw error

    revalidateFinance()
  },
})

export const updateTransaction = action({
  role: 'admin',
  schema: transactionUpdateSchema,
  handler: async ({ id, ...input }) => {
    await assertNotAuto(id)

    const supabase = await createClient()
    const { error } = await supabase
      .from('transactions')
      .update(input)
      .eq('id', id)
      .is('deleted_at', null)

    if (error) throw error

    revalidateFinance()
  },
})

export const deleteTransaction = action({
  role: 'admin',
  schema: transactionDeleteSchema,
  handler: async ({ id }) => {
    await assertNotAuto(id)

    const supabase = await createClient()
    const { error } = await supabase
      .from('transactions')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', id)
      .is('deleted_at', null)

    if (error) throw error

    revalidateFinance()
  },
})

/* -------------------------------------------------------------------------- */
/*                                 Categorias                                  */
/* -------------------------------------------------------------------------- */

export const createCategory = action({
  role: 'admin',
  schema: categorySchema,
  handler: async (input) => {
    const supabase = await createClient()
    const { error } = await supabase.from('categories').insert(input)
    if (error) throw error

    revalidatePath(ROUTES.settings)
    revalidatePath(ROUTES.finance)
  },
})

export const updateCategory = action({
  role: 'admin',
  schema: categoryUpdateSchema,
  handler: async ({ id, ...input }) => {
    const supabase = await createClient()

    const { data: category } = await supabase
      .from('categories')
      .select('is_system')
      .eq('id', id)
      .maybeSingle()

    if (!category) throw new NotFoundError('Categoria')

    // "Passagens" é referenciada pelo NOME dentro do trigger de receita.
    // Renomeá-la faria o trigger falhar em toda venda futura.
    if (category.is_system) {
      throw new AppError('Categorias do sistema não podem ser alteradas.')
    }

    const { error } = await supabase
      .from('categories')
      .update({ name: input.name, color: input.color, icon: input.icon })
      .eq('id', id)

    if (error) throw error

    revalidatePath(ROUTES.settings)
    revalidatePath(ROUTES.finance)
  },
})

export const deleteCategory = action({
  role: 'admin',
  schema: categoryDeleteSchema,
  handler: async ({ id }) => {
    const supabase = await createClient()

    const { data: category } = await supabase
      .from('categories')
      .select('is_system')
      .eq('id', id)
      .maybeSingle()

    if (!category) throw new NotFoundError('Categoria')
    if (category.is_system) {
      throw new AppError('Categorias do sistema não podem ser excluídas.')
    }

    const { count } = await supabase
      .from('transactions')
      .select('id', { count: 'exact', head: true })
      .eq('category_id', id)
      .is('deleted_at', null)

    if (count && count > 0) {
      throw new AppError(
        `Esta categoria tem ${count} lançamento(s). Reclassifique-os antes de excluí-la.`,
      )
    }

    const { error } = await supabase.from('categories').delete().eq('id', id)
    if (error) throw error

    revalidatePath(ROUTES.settings)
    revalidatePath(ROUTES.finance)
  },
})
