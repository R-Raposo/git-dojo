import { Link, Outlet, useLocation } from 'react-router-dom'
import './RootLayout.css'

function RootLayout() {
  const location = useLocation()

  return (
    <div className="root-layout">
      <header className="root-layout-header">
        <Link to="/" className="root-layout-title">
          Git Learning Game
        </Link>
        <nav className="root-layout-nav">
          <Link to="/what-is-git">What is git?</Link>
          <Link to="/learn">Learning</Link>
          <Link to="/playground">Playground</Link>
        </nav>
      </header>
      <main className="root-layout-main">
        {/* Keyed by pathname so navigating between routes that render the
            same component type (e.g. LessonPage's walkthrough vs. challenge
            routes) always remounts rather than reusing state across pages. */}
        <Outlet key={location.pathname} />
      </main>
    </div>
  )
}

export default RootLayout
