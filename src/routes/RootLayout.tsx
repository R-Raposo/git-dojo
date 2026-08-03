import { Link, Outlet, useLocation } from 'react-router-dom'
import AppBackground from '../components/AppBackground/AppBackground'
import ThemeToggle from '../components/ThemeToggle/ThemeToggle'
import './RootLayout.css'

function RootLayout() {
  const location = useLocation()

  return (
    <div className="root-layout">
      <AppBackground />
      <header className="root-layout-header">
        <Link to="/" className="root-layout-title">
          <img
            src={`${import.meta.env.BASE_URL}gitdojo.png`}
            alt=""
            className="root-layout-logo"
          />
          GitDojo
        </Link>
        <div className="root-layout-header-right">
          <nav className="root-layout-nav">
            <Link to="/what-is-git">What is git?</Link>
            <Link to="/learn">Learning</Link>
            <Link to="/playground">Playground</Link>
          </nav>
          <ThemeToggle />
        </div>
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
