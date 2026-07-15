import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Expresso Prime',
    short_name: 'Prime',
    description: 'Gestão de viagens, passageiros e financeiro da Expresso Prime.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#ffffff',
    theme_color: '#1f5bd7',
    lang: 'pt-BR',
    categories: ['business', 'productivity', 'travel'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      {
        name: 'Minhas viagens',
        short_name: 'Viagens',
        description: 'Abrir a próxima viagem e fazer o check-in',
        url: '/motorista',
      },
      {
        name: 'Dashboard',
        short_name: 'Painel',
        description: 'Indicadores do dia',
        url: '/dashboard',
      },
    ],
  }
}
