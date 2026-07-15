import type { Metadata, Viewport } from 'next'
import { Geist } from 'next/font/google'
import Script from 'next/script'
import { cn } from '@/lib/utils'
import { Providers } from '@/providers'
import { THEME_SCRIPT } from '@/providers/theme-provider'
import './globals.css'

const geist = Geist({ subsets: ['latin'], variable: '--font-sans' })

export const metadata: Metadata = {
  title: {
    default: 'Expresso Prime',
    template: '%s · Expresso Prime',
  },
  description: 'Gestão de viagens, passageiros e financeiro da Expresso Prime.',
  applicationName: 'Expresso Prime',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Expresso Prime',
  },
  formatDetection: { telephone: false },
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#12161f' },
  ],
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  viewportFit: 'cover',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning className={cn(geist.variable)}>
      <body className="min-h-dvh bg-background font-sans text-foreground">
        {/*
          Aplica o tema ANTES da primeira pintura — sem isto, quem usa o tema
          escuro vê um flash branco a cada carregamento.

          `next/script` com `beforeInteractive` injeta a tag no HTML, FORA da
          árvore React. Renderizar um `<script>` dentro de um componente (que é
          o que o next-themes fazia) é erro no React 19: scripts renderizados no
          cliente nunca chegam a executar.
        */}
        <Script id="theme" strategy="beforeInteractive">
          {THEME_SCRIPT}
        </Script>

        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
