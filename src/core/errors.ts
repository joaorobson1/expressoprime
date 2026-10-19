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

/** O que importa de um erro do Postgres (driver do Neon / node-postgres). */
interface PgError {
  code: string
  message: string
  constraint?: string
}

/**
 * Traduz erros do Postgres para linguagem de usuário.
 *
 * Sem isso, uma violação de índice único chega na tela como
 * 'duplicate key value violates unique constraint "passengers_cpf_key"'.
 */
const PG_MESSAGES: Record<string, (e: PgError) => string> = {
  '23505': (e) => {
    const where = `${e.constraint ?? ''} ${e.message}`
    if (where.includes('cpf')) return 'Já existe um cadastro com este CPF.'
    if (where.includes('plate')) return 'Já existe um veículo com esta placa.'
    if (where.includes('email')) return 'Este e-mail já está em uso.'
    if (where.includes('seat')) return 'Este assento já está ocupado nesta viagem.'
    if (where.includes('trip_passengers_trip_id_passenger_id'))
      return 'Este passageiro já está nesta viagem.'
    return 'Já existe um registro com estes dados.'
  },
  '23503': () => 'Este registro está vinculado a outros e não pode ser removido.',
  '23514': () => 'Os dados informados violam uma regra de validação.',
  '22P02': () => 'Identificador inválido.',
  '42501': () => 'Você não tem permissão para executar esta ação.',
  P0001: (e) => e.message, // RAISE EXCEPTION dos nossos triggers — já em português
}

/**
 * O Drizzle embrulha o erro do driver (`DrizzleQueryError`) e guarda o
 * original em `cause`. Procuramos o primeiro objeto com `code` de Postgres.
 */
function findPgError(error: unknown, depth = 0): PgError | null {
  if (!error || typeof error !== 'object' || depth > 4) return null
  const e = error as Record<string, unknown>
  if (typeof e.code === 'string' && typeof e.message === 'string' && /^[0-9A-Z]{5}$/.test(e.code)) {
    return { code: e.code, message: e.message, constraint: e.constraint as string | undefined }
  }
  return findPgError(e.cause, depth + 1)
}

/** Converte qualquer erro capturado numa mensagem exibível. */
export function toUserMessage(error: unknown): string {
  if (error instanceof AppError) return error.message
  const pg = findPgError(error)
  if (pg) return PG_MESSAGES[pg.code]?.(pg) ?? 'Não foi possível concluir a operação.'
  return 'Ocorreu um erro inesperado. Tente novamente.'
}
