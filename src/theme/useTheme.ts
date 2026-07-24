import { useState } from 'react'
import { createThemeStore } from './createThemeStore'
import type { Theme } from './types'

const themeStore = createThemeStore(window.localStorage)

function readCurrentTheme(): Theme {
  const attr = document.documentElement.dataset.theme
  return attr === 'dark' ? 'dark' : 'light'
}

export function useTheme(): { theme: Theme; toggleTheme: () => void } {
  const [theme, setThemeState] = useState<Theme>(readCurrentTheme)

  function toggleTheme(): void {
    setThemeState((prev) => {
      const next: Theme = prev === 'dark' ? 'light' : 'dark'
      document.documentElement.dataset.theme = next
      themeStore.setTheme(next)
      return next
    })
  }

  return { theme, toggleTheme }
}
