import { randomUUID } from 'node:crypto'
import { readdirSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import withSerwistInit from '@serwist/next'
import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // Relatórios (.xlsx/.pdf) são gerados só no servidor.
  serverExternalPackages: ['exceljs', '@react-pdf/renderer'],
}

const isDev = process.env.NODE_ENV === 'development'

/**
 * Precache: os arquivos de public/ (ícones, manifest) + a página /offline.
 *
 * O /offline precisa estar no precache para o fallback do service worker
 * funcionar — e passar `additionalPrecacheEntries` SUBSTITUI o glob padrão de
 * public/, por isso a lista é montada à mão. A revisão muda a cada build.
 */
function precacheEntries() {
  const revision = process.env.VERCEL_GIT_COMMIT_SHA ?? randomUUID()
  const publicDir = join(process.cwd(), 'public')
  const files = readdirSync(publicDir, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && !f.name.startsWith('sw') && !f.name.startsWith('swe-worker'))
    .map((f) => '/' + relative(publicDir, join(f.parentPath, f.name)).split(sep).join('/'))

  return [...files.map((url) => ({ url, revision })), { url: '/offline', revision }]
}

/**
 * O Serwist injeta configuração de webpack, e o Next 16 usa Turbopack por padrão —
 * os dois juntos quebram o build. Em desenvolvimento o service worker fica
 * desligado (serviria código velho e atrapalharia o hot reload), então o
 * Serwist só entra no build de produção, que roda com `--webpack`.
 */
export default isDev
  ? nextConfig
  : withSerwistInit({
      swSrc: 'src/app/sw.ts',
      swDest: 'public/sw.js',
      // NÃO recarregar ao voltar a conexão: o reload abortava o envio da fila
      // de check-in e apagava formulários em andamento. A fila e o
      // router.refresh() já atualizam a tela.
      reloadOnOnline: false,
      additionalPrecacheEntries: precacheEntries(),
    })(nextConfig)
