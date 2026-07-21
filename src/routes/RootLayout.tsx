import { Link, Outlet, useLocation } from 'react-router-dom'

function RootLayout() {
  const location = useLocation()

  return (
    <div>
      <header>
        <Link to="/">Git Learning Game</Link>
      </header>
      <main>
        {/* Keyed by pathname so navigating between routes that render the
            same component type (e.g. LessonPage's walkthrough vs. challenge
            routes) always remounts rather than reusing state across pages. */}
        <Outlet key={location.pathname} />
      </main>
    </div>
  )
}

export default RootLayout
