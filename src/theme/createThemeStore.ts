import type { Theme, ThemeStore } from './types'

const STORAGE_KEY = 'good2git:theme'

function isTheme(value: unknown): value is Theme {
  return value === 'light' || value === 'dark'
}

export function createThemeStore(storage: Storage): ThemeStore {
  return {
    getTheme(): Theme | null {
      try {
        const raw = storage.getItem(STORAGE_KEY)
        return isTheme(raw) ? raw : null
      } catch {
        return null
      }
    },
    setTheme(theme: Theme): void {
      try {
        storage.setItem(STORAGE_KEY, theme)
      } catch {
        // Low-stakes: the next getTheme()/setTheme() call simply re-attempts storage.
      }
    },
  }
}
