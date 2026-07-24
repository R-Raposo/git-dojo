export type Theme = 'light' | 'dark'

export interface ThemeStore {
  getTheme(): Theme | null
  setTheme(theme: Theme): void
}
