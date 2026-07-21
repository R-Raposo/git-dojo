import { createBrowserRouter } from 'react-router-dom'
import RootLayout from './routes/RootLayout'
import WorldListPage from './routes/WorldListPage'
import LessonPage from './routes/LessonPage'
import PlaygroundPage from './routes/PlaygroundPage'
import DevCommitGraphPage from './routes/DevCommitGraphPage'

export const router = createBrowserRouter([
  {
    path: '/',
    element: <RootLayout />,
    children: [
      { index: true, element: <WorldListPage /> },
      { path: 'world/:worldId/lesson/:lessonId', element: <LessonPage /> },
      {
        path: 'world/:worldId/lesson/:lessonId/challenge',
        element: <LessonPage startInChallenge />,
      },
      { path: 'playground', element: <PlaygroundPage /> },
      ...(import.meta.env.DEV
        ? [{ path: 'dev/commit-graph', element: <DevCommitGraphPage /> }]
        : []),
    ],
  },
])
