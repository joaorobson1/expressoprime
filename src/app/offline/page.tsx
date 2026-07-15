import { WifiOff } from 'lucide-react'

export const metadata = { title: 'Sem conexão' }

export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
      <div className="flex size-16 items-center justify-center rounded-2xl bg-muted">
        <WifiOff className="size-8 text-muted-foreground" aria-hidden />
      </div>
      <div className="space-y-1.5">
        <h1 className="text-xl font-semibold">Você está sem conexão</h1>
        <p className="max-w-sm text-sm text-muted-foreground">
          As telas já visitadas continuam disponíveis. Os check-ins feitos agora ficam
          guardados no aparelho e são enviados assim que a internet voltar.
        </p>
      </div>
    </main>
  )
}
