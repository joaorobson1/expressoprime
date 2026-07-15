import type { PostgrestError } from '@supabase/supabase-js'

/** Erro de negócio previsto — a mensagem é segura para exibir ao usuário. */
export class AppError extends Error {
  constructor(
    message: string,
    readonly code: string = 'APP_ERROR',
  ) {
    super(message)
    this.name = 'AppError'
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Você precisa estar autenticado.') {
    super(message, 'UNAUTHORIZED')
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Você não tem permissão para executar esta ação.') {
    super(message, 'FORBIDDEN')
  }
}

export class NotFoundError extends AppError {
  constructor(entity = 'Registro') {
    super(`${entity} não encontrado.`, 'NOT_FOUND')
  }
}

/**
 * Traduz erros do Postgres para linguagem de usuário.
 *
 * Sem isso, uma violação de índice único chega na tela como
 * 'duplicate key value violates unique constraint "passengers_cpf_key"'.
 */
const PG_MESSAGES: Record<string, (e: PostgrestError) => string> = {
  '23505': (e) => {
    if (e.message.includes('cpf')) return 'Já existe um cadastro com este CPF.'
    if (e.message.includes('plate')) return 'Já existe um veículo com esta placa.'
    if (e.message.includes('email')) return 'Este e-mail já está em uso.'
    if (e.message.includes('trip_passengers_trip_id_passenger_id'))
      return 'Este passageiro já está nesta viagem.'
    return 'Já existe um registro com estes dados.'
  },
  '23503': () => 'Este registro está vinculado a outros e não pode ser removido.',
  '23514': () => 'Os dados informados violam uma regra de validação.',
  '42501': () => 'Você não tem permissão para executar esta ação.',
  P0001: (e) => e.message, // RAISE EXCEPTION dos nossos triggers — já em português
}

export function messageFromPostgrest(error: PostgrestError): string {
  return PG_MESSAGES[error.code]?.(error) ?? 'Não foi possível concluir a operação.'
}

/** Converte qualquer erro capturado numa mensagem exibível. */
export function toUserMessage(error: unknown): string {
  if (error instanceof AppError) return error.message
  if (isPostgrestError(error)) return messageFromPostgrest(error)
  return 'Ocorreu um erro inesperado. Tente novamente.'
}

function isPostgrestError(error: unknown): error is PostgrestError {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    'message' in error &&
    'details' in error
  )
}
