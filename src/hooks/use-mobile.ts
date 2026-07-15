'use client'

import { useSyncExternalStore } from 'react'

const MOBILE_BREAKPOINT = 768
const QUERY = `(max-width: ${MOBILE_BREAKPOINT - 1}px)`

/**
 * Detecta viewport móvel.
 *
 * `useSyncExternalStore` no lugar de `useState` + `useEffect`: o snapshot do
 * servidor é `false`, então não existe render em cascata nem "flash" de layout
 * desktop antes do efeito rodar.
 */
export function useIsMobile(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const mql = window.matchMedia(QUERY)
      mql.addEventListener('change', onChange)
      return () => mql.removeEventListener('change', onChange)
    },
    () => window.matchMedia(QUERY).matches,
    () => false,
  )
}
