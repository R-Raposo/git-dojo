import type { Theme, ThemeStore } from './types'

export function resolveInitialTheme(store: ThemeStore, matchesDark: boolean): Theme {
  const stored = store.getTheme()
  if (stored !== null) return stored
  return matchesDark ? 'dark' : 'light'
}
