import { Link, Outlet } from 'react-router-dom'

function RootLayout() {
  return (
    <div>
      <header>
        <Link to="/">Git Learning Game</Link>
      </header>
      <main>
        <Outlet />
      </main>
    </div>
  )
}

export default RootLayout
