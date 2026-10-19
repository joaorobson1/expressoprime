/// <reference lib="webworker" />
import { defaultCache } from '@serwist/next/worker'
import type { PrecacheEntry, SerwistGlobalConfig } from 'serwist'
import { NetworkFirst, NetworkOnly, Serwist } from 'serwist'

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined
  }
}

declare const self: ServiceWorkerGlobalScope

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [
    {
      // API nunca passa pelo cache: login (/api/auth), documentos pessoais
      // (/api/files), relatórios e backup. E o SW nunca repete um POST — o
      // check-in offline tem fila própria com chave de idempotência.
      matcher: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith('/api/'),
      handler: new NetworkOnly(),
    },
    {
      // Páginas e payloads RSC: rede primeiro, com timeout curto — com sinal
      // fraco, em 4 s cai na última versão salva em vez de ficar pendurado.
      // O cache é apagado no logout (ver ClearOfflineData na tela de login).
      matcher: ({ request, sameOrigin }) =>
        sameOrigin && (request.mode === 'navigate' || request.headers.get('RSC') === '1'),
      handler: new NetworkFirst({ cacheName: 'pages', networkTimeoutSeconds: 4 }),
    },
    ...defaultCache,
  ],
  fallbacks: {
    entries: [
      {
        url: '/offline',
        matcher: ({ request }) => request.destination === 'document',
      },
    ],
  },
})

serwist.addEventListeners()
