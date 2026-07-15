import { redirect } from 'next/navigation'

/**
 * O middleware já redireciona "/" para a home do papel do usuário
 * (/dashboard ou /motorista). Esta página é apenas a rede de segurança.
 */
export default function RootPage() {
  redirect('/login')
}
