import { defineConfig } from 'vite'
import { configDefaults } from 'vitest/config'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    exclude: [
      ...configDefaults.exclude,
      '.claude/worktrees/**',
      '.worktrees/**',
      'e2e/**',
    ],
    // Node >=25 exposes a built-in localStorage that shadows jsdom's
    // real Storage but is inert without --localstorage-file.
    execArgv: ['--no-experimental-webstorage'],
  },
})
