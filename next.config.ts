import withSerwistInit from '@serwist/next'
import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  experimental: {
    // Server Actions recebem upload de documentos (CNH, CRLV, comprovantes).
    serverActions: { bodySizeLimit: '10mb' },
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.supabase.co',
        pathname: '/storage/v1/object/**',
      },
    ],
  },
  // exceljs e @react-pdf/renderer só rodam no servidor (geração de relatórios).
  serverExternalPackages: ['exceljs', '@react-pdf/renderer'],
}

const isDev = process.env.NODE_ENV === 'development'

const withSerwist = withSerwistInit({
  swSrc: 'src/app/sw.ts',
  swDest: 'public/sw.js',
  disable: isDev,
  reloadOnOnline: true,
})

/**
 * O Serwist injeta configuração de webpack, e o Next 16 usa Turbopack por padrão —
 * os dois juntos quebram o build. Em desenvolvimento o service worker já fica
 * desligado (ele serviria código velho e atrapalharia o hot reload), então
 * aplicamos o Serwist apenas no build de produção, que roda com `--webpack`.
 */
export default isDev ? nextConfig : withSerwist(nextConfig)
