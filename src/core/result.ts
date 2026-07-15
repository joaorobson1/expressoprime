/**
 * Contrato único de retorno das Server Actions.
 *
 * Server Actions não devem lançar exceções para o cliente: em produção o Next
 * mascara a mensagem ("An error occurred in the Server Components render"),
 * e o usuário fica sem explicação. Toda action devolve um `ActionResult`.
 */
export type ActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> }

export function ok(): ActionResult<void>
export function ok<T>(data: T): ActionResult<T>
export function ok<T>(data?: T): ActionResult<T | void> {
  return { ok: true, data: data as T }
}

export function fail(
  error: string,
  fieldErrors?: Record<string, string[]>,
): ActionResult<never> {
  return { ok: false, error, fieldErrors }
}
