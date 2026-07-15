'use client'

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useTableParams } from '@/hooks/use-table-params'

const ALL = '__all__'

/**
 * Filtro de tabela ligado à URL.
 *
 * O Radix Select não aceita `value=""` (string vazia é o estado "sem seleção"),
 * então "Todos" usa um sentinel e é traduzido para a ausência do parâmetro.
 */
export function FilterSelect({
  param,
  options,
  placeholder,
  allLabel = 'Todos',
  className,
}: {
  param: string
  options: { value: string; label: string }[]
  placeholder: string
  allLabel?: string
  className?: string
}) {
  const { get, setParams } = useTableParams()
  const current = get(param) || ALL

  return (
    <Select
      value={current}
      onValueChange={(value) => setParams({ [param]: value === ALL ? null : value })}
    >
      <SelectTrigger className={className ?? 'w-44'} aria-label={placeholder}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{allLabel}</SelectItem>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
