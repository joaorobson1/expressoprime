import { cn } from '@/lib/utils'

/** Marca da Expresso Prime. `size` controla a altura do símbolo. */
export function Logo({
  className,
  showWordmark = true,
  size = 'md',
}: {
  className?: string
  showWordmark?: boolean
  size?: 'sm' | 'md' | 'lg'
}) {
  const symbol = { sm: 'size-7', md: 'size-9', lg: 'size-12' }[size]
  const wordmark = { sm: 'text-sm', md: 'text-base', lg: 'text-xl' }[size]

  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <div
        className={cn(
          'flex shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm',
          symbol,
        )}
        aria-hidden
      >
        <svg viewBox="0 0 24 24" fill="none" className="size-[60%]">
          <path
            d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v9a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 15.5v-9Z"
            fill="currentColor"
            opacity="0.25"
          />
          <path
            d="M6 7.5h12M6 11h5m-5 0h.01M13 11h5"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <circle cx="8" cy="18.5" r="1.6" fill="currentColor" />
          <circle cx="16" cy="18.5" r="1.6" fill="currentColor" />
          <path
            d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v9a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 15.5v-9Z"
            stroke="currentColor"
            strokeWidth="1.6"
          />
        </svg>
      </div>

      {showWordmark && (
        <div className={cn('leading-none', wordmark)}>
          <span className="font-semibold tracking-tight">Expresso</span>{' '}
          <span className="font-semibold tracking-tight text-primary">Prime</span>
        </div>
      )}
    </div>
  )
}
