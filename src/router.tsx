import { createBrowserRouter } from 'react-router-dom'
import RootLayout from './routes/RootLayout'
import WorldListPage from './routes/WorldListPage'
import LessonPage from './routes/LessonPage'
import PlaygroundPage from './routes/PlaygroundPage'

export const router = createBrowserRouter([
  {
    path: '/',
    element: <RootLayout />,
    children: [
      { index: true, element: <WorldListPage /> },
      { path: 'world/:worldId/lesson/:lessonId', element: <LessonPage /> },
      { path: 'playground', element: <PlaygroundPage /> },
    ],
  },
])
