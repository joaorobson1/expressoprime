'use client'

import { useSyncExternalStore } from 'react'

const subscribe = (callback: () => void) => {
  window.addEventListener('online', callback)
  window.addEventListener('offline', callback)
  return () => {
    window.removeEventListener('online', callback)
    window.removeEventListener('offline', callback)
  }
}

/**
 * Estado da conexão.
 *
 * `useSyncExternalStore` em vez de `useState` + `useEffect`: o valor do servidor
 * é `true` (não há `navigator` lá), então o React não acusa mismatch de
 * hidratação e a tela não pisca "offline" no primeiro render.
 */
export function useOnline(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  )
}
