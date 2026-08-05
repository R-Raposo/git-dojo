import { useEffect, useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import AppBackground from '../components/AppBackground/AppBackground'
import ThemeToggle from '../components/ThemeToggle/ThemeToggle'
import './RootLayout.css'

function RootLayout() {
  const location = useLocation()
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false)

  useEffect(() => {
    setIsMobileNavOpen(false)
  }, [location.pathname])

  function closeMobileNav() {
    setIsMobileNavOpen(false)
  }

  return (
    <div className="root-layout">
      <AppBackground />
      <header className="root-layout-header">
        <Link to="/" className="root-layout-title" onClick={closeMobileNav}>
          <img
            src={`${import.meta.env.BASE_URL}gitdojo.png`}
            alt=""
            className="root-layout-logo"
          />
          GitDojo
        </Link>
        <div className="root-layout-header-controls">
          <div
            id="root-layout-mobile-nav"
            className={
              isMobileNavOpen
                ? 'root-layout-header-right root-layout-header-right-open'
                : 'root-layout-header-right'
            }
          >
            <nav className="root-layout-nav">
              <Link to="/what-is-git" onClick={closeMobileNav}>
                What is git?
              </Link>
              <Link to="/learn" onClick={closeMobileNav}>
                Learning
              </Link>
              <Link to="/playground" onClick={closeMobileNav}>
                Playground
              </Link>
            </nav>
          </div>
          <ThemeToggle />
          <button
            type="button"
            className="root-layout-menu-button"
            aria-label={isMobileNavOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={isMobileNavOpen}
            aria-controls="root-layout-mobile-nav"
            onClick={() => setIsMobileNavOpen((open) => !open)}
          >
            <span className="root-layout-menu-icon" aria-hidden="true" />
          </button>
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
