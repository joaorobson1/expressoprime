'use server'

import { and, count, eq, isNull, sql } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { action } from '@/core/action'
import { ROUTES } from '@/core/constants'
import { AppError, NotFoundError } from '@/core/errors'
import { withUser, type Tx } from '@/db'
import { categories, transactions } from '@/db/schema'
import type { TransactionType } from '@/types/database.types'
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
async function assertNotAuto(tx: Tx, id: string) {
  const [row] = await tx
    .select({ is_auto: transactions.is_auto })
    .from(transactions)
    .where(and(eq(transactions.id, id), isNull(transactions.deleted_at)))
    .for('update')
    .limit(1)

  if (!row) throw new NotFoundError('Lançamento')

  if (row.is_auto) {
    throw new AppError(
      'Este lançamento vem de uma passagem vendida. Altere o valor pela viagem — o financeiro acompanha sozinho.',
    )
  }
}

/**
 * A categoria precisa existir, ser do mesmo tipo do lançamento e não ser de
 * sistema: "Passagens" lançada à mão contaria a receita em dobro (o trigger já
 * a gera a partir da venda).
 */
async function assertCategoryUsable(tx: Tx, categoryId: string, type: TransactionType) {
  const [category] = await tx
    .select({ type: categories.type, is_system: categories.is_system })
    .from(categories)
    .where(eq(categories.id, categoryId))
    .limit(1)

  if (!category) throw new NotFoundError('Categoria')
  if (category.is_system) {
    throw new AppError('Esta categoria é preenchida automaticamente pelo sistema e não aceita lançamentos manuais.')
  }
  if (category.type !== type) {
    throw new AppError(
      type === 'income'
        ? 'Escolha uma categoria de entrada para este lançamento.'
        : 'Escolha uma categoria de saída para este lançamento.',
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
    await withUser(user.id, async (tx) => {
      await assertCategoryUsable(tx, input.category_id, input.type)
      await tx.insert(transactions).values({ ...input, is_auto: false, created_by: user.id })
    })

    revalidateFinance()
  },
})

export const updateTransaction = action({
  role: 'admin',
  schema: transactionUpdateSchema,
  handler: async ({ id, ...input }, { user }) => {
    await withUser(user.id, async (tx) => {
      await assertNotAuto(tx, id)
      await assertCategoryUsable(tx, input.category_id, input.type)

      await tx
        .update(transactions)
        .set(input)
        .where(
          and(eq(transactions.id, id), isNull(transactions.deleted_at), eq(transactions.is_auto, false)),
        )
    })

    revalidateFinance()
  },
})

export const deleteTransaction = action({
  role: 'admin',
  schema: transactionDeleteSchema,
  handler: async ({ id }, { user }) => {
    await withUser(user.id, async (tx) => {
      await assertNotAuto(tx, id)

      await tx
        .update(transactions)
        .set({ deleted_at: sql`now()` })
        .where(
          and(eq(transactions.id, id), isNull(transactions.deleted_at), eq(transactions.is_auto, false)),
        )
    })

    revalidateFinance()
  },
})

/* -------------------------------------------------------------------------- */
/*                                 Categorias                                  */
/* -------------------------------------------------------------------------- */

async function getEditableCategory(tx: Tx, id: string, verb: 'alteradas' | 'excluídas') {
  const [category] = await tx
    .select({ is_system: categories.is_system })
    .from(categories)
    .where(eq(categories.id, id))
    .limit(1)

  if (!category) throw new NotFoundError('Categoria')

  // "Passagens" é referenciada pelo NOME dentro do trigger de receita.
  // Renomeá-la/excluí-la faria o trigger falhar em toda venda futura.
  if (category.is_system) throw new AppError(`Categorias do sistema não podem ser ${verb}.`)
}

export const createCategory = action({
  role: 'admin',
  schema: categorySchema,
  handler: async (input, { user }) => {
    await withUser(user.id, (tx) =>
      tx.insert(categories).values({
        name: input.name,
        type: input.type,
        color: input.color,
        icon: input.icon,
        is_system: false,
      }),
    )

    revalidatePath(ROUTES.settings)
    revalidatePath(ROUTES.finance)
  },
})

export const updateCategory = action({
  role: 'admin',
  schema: categoryUpdateSchema,
  handler: async ({ id, ...input }, { user }) => {
    await withUser(user.id, async (tx) => {
      await getEditableCategory(tx, id, 'alteradas')
      await tx
        .update(categories)
        .set({ name: input.name, color: input.color, icon: input.icon })
        .where(eq(categories.id, id))
    })

    revalidatePath(ROUTES.settings)
    revalidatePath(ROUTES.finance)
  },
})

export const deleteCategory = action({
  role: 'admin',
  schema: categoryDeleteSchema,
  handler: async ({ id }, { user }) => {
    await withUser(user.id, async (tx) => {
      await getEditableCategory(tx, id, 'excluídas')

      const [{ total }] = await tx
        .select({ total: count() })
        .from(transactions)
        .where(and(eq(transactions.category_id, id), isNull(transactions.deleted_at)))

      if (total > 0) {
        throw new AppError(
          `Esta categoria tem ${total} lançamento(s). Reclassifique-os antes de excluí-la.`,
        )
      }

      // Lançamentos já excluídos (soft delete) ainda apontam para a categoria:
      // a FK `on delete restrict` barra a exclusão e o erro vira mensagem amigável.
      await tx.delete(categories).where(eq(categories.id, id))
    })

    revalidatePath(ROUTES.settings)
    revalidatePath(ROUTES.finance)
  },
})
