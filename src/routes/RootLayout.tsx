import { Link, Outlet, useLocation } from 'react-router-dom'

function RootLayout() {
  const location = useLocation()

  return (
    <div>
      <header>
        <Link to="/">Git Learning Game</Link>
      </header>
      <main>
        <Outlet key={location.pathname} />
      </main>
    </div>
  )
}

export default RootLayout
