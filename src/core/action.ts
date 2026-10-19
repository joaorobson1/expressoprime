import 'server-only'

import { z } from 'zod'
import { authorize, type SessionUser } from '@/features/auth/queries'
import type { UserRole } from '@/types/database.types'
import { toUserMessage } from './errors'
import { fail, ok, type ActionResult } from './result'

/**
 * Fábrica de Server Actions.
 *
 * Padroniza os três passos que TODA action precisa executar, na ordem certa:
 *   1. autorizar — o navegador não fala com o banco, então esta é A barreira
 *      (ações do motorista ainda conferem a posse da viagem no handler)
 *   2. validar a entrada com Zod — o MESMO schema usado pelo formulário
 *   3. traduzir qualquer erro numa mensagem exibível
 *
 * Sem isso, cada action repetiria o mesmo try/catch — e mais cedo ou mais tarde
 * uma delas esqueceria a checagem de papel.
 *
 * Actions sem entrada usam `schema: z.void()`.
 *
 * @example
 * export const createVehicle = action({
 *   role: 'admin',
 *   schema: vehicleSchema,
 *   handler: async (input, { user }) => { ... },
 * })
 */
export function action<TSchema extends z.ZodType, TResult>({
  schema,
  role,
  handler,
}: {
  schema: TSchema
  role?: UserRole
  handler: (input: z.output<TSchema>, ctx: { user: SessionUser }) => Promise<TResult>
}): (input: z.input<TSchema>) => Promise<ActionResult<TResult>> {
  return async (input: z.input<TSchema>): Promise<ActionResult<TResult>> => {
    try {
      const user = await authorize(role)

      const parsed = schema.safeParse(input)
      if (!parsed.success) {
        const { fieldErrors, formErrors } = z.flattenError(parsed.error)
        return fail(
          formErrors[0] ?? 'Verifique os campos destacados.',
          fieldErrors as Record<string, string[]>,
        )
      }

      return ok(await handler(parsed.data, { user }))
    } catch (error) {
      // O erro cru vai para o log do servidor; ao usuário, só a mensagem tratada.
      console.error('[action]', error)
      return fail(toUserMessage(error))
    }
  }
}
