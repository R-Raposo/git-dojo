import { defineConfig, loadEnv } from 'vite'
import { configDefaults } from 'vitest/config'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')

  return {
    // Set via VITE_BASE_PATH in a mode-specific .env file (e.g. .env.gh-pages)
    // when the app is served from a sub-path, such as a GitHub Pages project
    // site (https://<user>.github.io/<repo>/). Defaults to root, which is
    // correct for a custom domain or a GitHub user/org site.
    base: env.VITE_BASE_PATH || '/',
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
  }
})
