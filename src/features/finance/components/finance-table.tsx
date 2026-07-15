'use client'

import { Wallet } from 'lucide-react'
import { useMemo } from 'react'
import { DataTable } from '@/components/data-table/data-table'
import { FilterSelect } from '@/components/data-table/filter-select'
import { SearchInput } from '@/components/data-table/search-input'
import { EmptyState } from '@/components/shared/empty-state'
import { TRANSACTION_TYPE_OPTIONS } from '@/core/constants'
import type { Paginated } from '@/core/pagination'
import type { TransactionRow } from '../queries'
import { buildTransactionColumns } from './transaction-columns'
import { TransactionFormDialog, type TransactionFormOptions } from './transaction-form-dialog'

/**
 * As colunas dependem das opções do formulário (categorias e viagens), então
 * são construídas no cliente — e memoizadas, senão a tabela remontaria a cada
 * render e perderia o estado.
 */
export function FinanceTable({
  data,
  perPage,
  options,
}: {
  data: Paginated<TransactionRow>
  perPage: number
  options: TransactionFormOptions
}) {
  const columns = useMemo(() => buildTransactionColumns(options), [options])

  return (
    <DataTable
      columns={columns}
      data={data}
      perPage={perPage}
      toolbar={
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <SearchInput placeholder="Buscar na descrição…" />
          <FilterSelect
            param="type"
            placeholder="Tipo"
            allLabel="Entradas e saídas"
            options={TRANSACTION_TYPE_OPTIONS}
          />
          <FilterSelect
            param="category"
            placeholder="Categoria"
            allLabel="Todas as categorias"
            options={options.categories.map((c) => ({ value: c.id, label: c.name }))}
          />
        </div>
      }
      empty={
        <EmptyState
          icon={Wallet}
          title="Nenhum lançamento"
          description="As passagens vendidas entram sozinhas. Registre aqui as despesas: combustível, pedágio, alimentação…"
          action={<TransactionFormDialog options={options} />}
        />
      }
    />
  )
}
