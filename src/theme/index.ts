import { createThemeStore } from './createThemeStore'

export type { Theme, ThemeStore } from './types'
export { createThemeStore }
export { useTheme } from './useTheme'
export { resolveInitialTheme } from './resolveInitialTheme'

const defaultStore = createThemeStore(window.localStorage)
export const getTheme = defaultStore.getTheme
export const setTheme = defaultStore.setTheme
