'use client'

import { forwardRef } from 'react'
import { Input } from '@/components/ui/input'
import { formatCpf, formatPhone, formatPlate, onlyDigits, parseCurrency } from '@/lib/formatters'

/**
 * Inputs mascarados.
 *
 * Regra: a MÁSCARA é da UI; o VALOR é cru. O `onChange` sempre entrega dígitos
 * (ou número, no caso de dinheiro) — nunca "(38) 99999-8888". Isso mantém o
 * schema Zod e o banco livres de formatação e evita o bug clássico de salvar
 * a máscara junto com o dado.
 */

type BaseProps = Omit<React.ComponentProps<typeof Input>, 'value' | 'onChange'> & {
  value: string
  onChange: (value: string) => void
}

export const PhoneInput = forwardRef<HTMLInputElement, BaseProps>(
  ({ value, onChange, ...props }, ref) => (
    <Input
      ref={ref}
      type="tel"
      inputMode="numeric"
      autoComplete="tel"
      placeholder="(38) 99999-8888"
      value={value ? formatPhone(value) : ''}
      onChange={(e) => onChange(onlyDigits(e.target.value).slice(0, 11))}
      {...props}
    />
  ),
)
PhoneInput.displayName = 'PhoneInput'

export const CpfInput = forwardRef<HTMLInputElement, BaseProps>(
  ({ value, onChange, ...props }, ref) => (
    <Input
      ref={ref}
      inputMode="numeric"
      placeholder="000.000.000-00"
      value={value ? formatCpf(value) : ''}
      onChange={(e) => onChange(onlyDigits(e.target.value).slice(0, 11))}
      {...props}
    />
  ),
)
CpfInput.displayName = 'CpfInput'

export const PlateInput = forwardRef<HTMLInputElement, BaseProps>(
  ({ value, onChange, ...props }, ref) => (
    <Input
      ref={ref}
      placeholder="ABC1D23"
      className="uppercase"
      value={value ? formatPlate(value) : ''}
      onChange={(e) =>
        onChange(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 7))
      }
      {...props}
    />
  ),
)
PlateInput.displayName = 'PlateInput'

/**
 * Número. Entrega `number` ou `null` (campo vazio) — nunca a string do DOM.
 * É aqui que a conversão acontece, e não no schema Zod.
 */
export const NumberInput = forwardRef<
  HTMLInputElement,
  Omit<React.ComponentProps<typeof Input>, 'value' | 'onChange' | 'type'> & {
    value: number | null | undefined
    onChange: (value: number | null) => void
    /** Campo obrigatório devolve 0 no lugar de null quando esvaziado. */
    nullable?: boolean
  }
>(({ value, onChange, nullable = true, className, ...props }, ref) => (
  <Input
    ref={ref}
    type="number"
    inputMode="numeric"
    className={`tabular ${className ?? ''}`}
    value={value ?? ''}
    onChange={(e) => {
      const raw = e.target.value
      if (raw === '') return onChange(nullable ? null : 0)
      const parsed = Number(raw)
      onChange(Number.isFinite(parsed) ? parsed : nullable ? null : 0)
    }}
    {...props}
  />
))
NumberInput.displayName = 'NumberInput'

/** Dinheiro. Entrega um `number` — o formulário nunca vê string formatada. */
export const CurrencyInput = forwardRef<
  HTMLInputElement,
  Omit<React.ComponentProps<typeof Input>, 'value' | 'onChange'> & {
    value: number | string
    onChange: (value: number) => void
  }
>(({ value, onChange, className, ...props }, ref) => (
  <div className="relative">
    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
      R$
    </span>
    <Input
      ref={ref}
      inputMode="decimal"
      placeholder="0,00"
      className={`tabular pl-9 ${className ?? ''}`}
      value={value === 0 || value === '' ? '' : String(value).replace('.', ',')}
      onChange={(e) => onChange(parseCurrency(e.target.value))}
      {...props}
    />
  </div>
))
CurrencyInput.displayName = 'CurrencyInput'
