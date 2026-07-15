'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useSyncExternalStore,
  type ReactNode,
} from 'react'

/**
 * Tema claro/escuro — implementação própria, no lugar do `next-themes`.
 *
 * Por quê: o next-themes renderiza a tag `<script>` anti-flash DENTRO da árvore
 * React. O React 19.2 passou a tratar isso como erro ("scripts renderizados no
 * cliente nunca executam"), e o erro estourava no RootLayout — ou seja, em toda
 * página do sistema.
 *
 * A solução é separar as duas responsabilidades:
 *  - o script que aplica a classe ANTES da primeira pintura é injetado pelo
 *    `next/script` (`beforeInteractive`), fora da árvore React;
 *  - este provider cuida apenas do estado e da troca em tempo de execução.
 */

export type Theme = 'light' | 'dark' | 'system'

export const THEME_STORAGE_KEY = 'expressoprime:theme'

/**
 * Roda antes de qualquer pintura. Se o tema fosse aplicado só depois da
 * hidratação, quem usa o tema escuro veria um flash branco a cada carregamento.
 */
export const THEME_SCRIPT = `(function(){try{
  var stored = localStorage.getItem('${THEME_STORAGE_KEY}') || 'system';
  var dark = stored === 'dark' || (stored === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
}catch(e){}})()`

/* -------------------------------------------------------------------------- */
/*                       Leitura reativa de fontes externas                    */
/* -------------------------------------------------------------------------- */

const THEME_EVENT = 'expressoprime:theme-change'

/**
 * `useSyncExternalStore` em vez de `useState` + `useEffect`: o snapshot do
 * servidor é 'system', e o React reconcilia depois da hidratação sem acusar
 * mismatch — nem dispara render em cascata.
 */
function useStoredTheme(): Theme {
  return useSyncExternalStore(
    (onChange) => {
      // `storage` cobre outra aba; o evento próprio cobre esta mesma aba.
      window.addEventListener('storage', onChange)
      window.addEventListener(THEME_EVENT, onChange)
      return () => {
        window.removeEventListener('storage', onChange)
        window.removeEventListener(THEME_EVENT, onChange)
      }
    },
    () => (localStorage.getItem(THEME_STORAGE_KEY) as Theme | null) ?? 'system',
    () => 'system',
  )
}

function usePrefersDark(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const media = window.matchMedia('(prefers-color-scheme: dark)')
      media.addEventListener('change', onChange)
      return () => media.removeEventListener('change', onChange)
    },
    () => window.matchMedia('(prefers-color-scheme: dark)').matches,
    () => false,
  )
}

/* -------------------------------------------------------------------------- */

interface ThemeContextValue {
  theme: Theme
  resolvedTheme: 'light' | 'dark'
  setTheme: (theme: Theme) => void
}

const ThemeContext = createContext<ThemeContextValue | null>(null)

export function ThemeProvider({ children }: { children: ReactNode }) {
  const theme = useStoredTheme()
  const prefersDark = usePrefersDark()

  const resolvedTheme: 'light' | 'dark' =
    theme === 'system' ? (prefersDark ? 'dark' : 'light') : theme

  // Sincroniza o DOM com o estado. É um efeito legítimo (escrita em sistema
  // externo), não um setState disfarçado.
  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle('dark', resolvedTheme === 'dark')
    // colorScheme faz o navegador pintar scrollbars e inputs nativos no tom certo.
    root.style.colorScheme = resolvedTheme
  }, [resolvedTheme])

  const setTheme = useCallback((next: Theme) => {
    localStorage.setItem(THEME_STORAGE_KEY, next)
    // `storage` não dispara na aba que escreveu — daí o evento próprio.
    window.dispatchEvent(new Event(THEME_EVENT))
  }, [])

  return (
    <ThemeContext.Provider value={{ theme, resolvedTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext)
  if (!context) throw new Error('useTheme precisa estar dentro de <ThemeProvider>')
  return context
}
