import { Navigate, createBrowserRouter } from 'react-router-dom'
import RootLayout from './routes/RootLayout'
import HomePage from './routes/HomePage'
import UnitListPage from './routes/UnitListPage'
import LessonPage from './routes/LessonPage'
import PlaygroundPage from './routes/PlaygroundPage'
import DevCommitGraphPage from './routes/DevCommitGraphPage'

// Vite derives BASE_URL from the configured `base` (see vite.config.ts), so this
// stays in sync automatically whether the app is built for root (custom domain)
// or a sub-path (GitHub Pages project site) — no separate config to update.
const basename = import.meta.env.BASE_URL.replace(/\/$/, '')

export const router = createBrowserRouter(
  [
    {
      path: '/',
      element: <RootLayout />,
      children: [
        { index: true, element: <HomePage /> },
        { path: 'learn', element: <UnitListPage /> },
        { path: 'learn/:lessonId', element: <LessonPage /> },
        {
          path: 'learn/:lessonId/challenge',
          element: <LessonPage startInChallenge />,
        },
        { path: 'playground', element: <PlaygroundPage /> },
        // Formerly its own page; keeps old links and bookmarks working.
        {
          path: 'what-is-git',
          element: <Navigate to="/#what-is-git" replace />,
        },
        ...(import.meta.env.DEV
          ? [{ path: 'dev/commit-graph', element: <DevCommitGraphPage /> }]
          : []),
      ],
    },
  ],
  { basename: basename || '/' },
)
