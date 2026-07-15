import { z } from 'zod'
import { onlyDigits } from './formatters'

/* -------------------------------------------------------------------------- */
/*                              Validadores puros                              */
/* -------------------------------------------------------------------------- */

/** Valida CPF pelos dois dígitos verificadores (módulo 11). */
export function isValidCpf(value: string): boolean {
  const cpf = onlyDigits(value)
  if (cpf.length !== 11) return false
  // Rejeita 000.000.000-00, 111.111.111-11 etc. — passam no cálculo, mas são inválidos.
  if (/^(\d)\1{10}$/.test(cpf)) return false

  const checkDigit = (length: number): number => {
    let sum = 0
    for (let i = 0; i < length; i++) {
      sum += Number(cpf[i]) * (length + 1 - i)
    }
    const rest = (sum * 10) % 11
    return rest === 10 ? 0 : rest
  }

  return checkDigit(9) === Number(cpf[9]) && checkDigit(10) === Number(cpf[10])
}

/** Celular ou fixo brasileiro, com DDD. */
export function isValidPhone(value: string): boolean {
  const d = onlyDigits(value)
  return d.length === 10 || d.length === 11
}

/** Aceita placa antiga (ABC1234) e Mercosul (ABC1D23). */
export function isValidPlate(value: string): boolean {
  const p = value.toUpperCase().replace(/[^A-Z0-9]/g, '')
  return /^[A-Z]{3}\d{4}$/.test(p) || /^[A-Z]{3}\d[A-Z]\d{2}$/.test(p)
}

/* -------------------------------------------------------------------------- */
/*                          Schemas Zod reutilizáveis                          */
/* -------------------------------------------------------------------------- */

/**
 * Todos os campos mascarados são normalizados para dígitos crus antes de
 * chegarem ao banco. A máscara é responsabilidade da UI, não do dado.
 */

export const cpfSchema = z
  .string()
  .trim()
  .transform(onlyDigits)
  .refine(isValidCpf, 'CPF inválido.')

export const phoneSchema = z
  .string()
  .trim()
  .transform(onlyDigits)
  .refine(isValidPhone, 'Telefone inválido. Informe o DDD.')

export const plateSchema = z
  .string()
  .trim()
  .transform((v) => v.toUpperCase().replace(/[^A-Z0-9]/g, ''))
  .refine(isValidPlate, 'Placa inválida.')

/** Campo de texto opcional: string vazia vira `null`, não `''`. */
export const optionalText = z
  .string()
  .trim()
  .transform((v) => (v === '' ? null : v))
  .nullable()
  .default(null)

export const optionalCpfSchema = z
  .string()
  .trim()
  .transform((v) => (v === '' ? null : onlyDigits(v)))
  .nullable()
  .default(null)
  .refine((v) => v === null || isValidCpf(v), 'CPF inválido.')

/**
 * Números vindos de formulário.
 *
 * `z.coerce.number()` tem tipo de ENTRADA `unknown` — o React Hook Form então
 * tipa o campo como `{}` e nada compila. Aqui o schema recebe `number` puro, e
 * a conversão de string→número é feita pelo `<NumberInput>`, que é onde ela
 * pertence: na borda da UI.
 */
export const moneySchema = z
  .number({ message: 'Informe um valor válido.' })
  .min(0, 'O valor não pode ser negativo.')
  .max(9_999_999, 'Valor acima do limite permitido.')
  .multipleOf(0.01, 'Use no máximo duas casas decimais.')

/** Inteiro opcional (ano, distância, duração): campo vazio vira `null`. */
export const optionalInt = (min: number, max: number, message = 'Valor inválido.') =>
  z.number().int(message).min(min, message).max(max, message).nullable().default(null)

export const optionalDecimal = (min: number, max: number, message = 'Valor inválido.') =>
  z.number().min(min, message).max(max, message).nullable().default(null)

export const requiredText = (field: string, min = 2) =>
  z.string().trim().min(min, `Informe ${field}.`)

export const uuidSchema = z.uuid('Registro inválido.')

/** Data opcional vinda de `<input type="date">` ("" → null). */
export const optionalDate = z
  .string()
  .trim()
  .transform((v) => (v === '' ? null : v))
  .nullable()
  .default(null)
