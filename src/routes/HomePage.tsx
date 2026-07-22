import { Link } from 'react-router-dom'
import './HomePage.css'

function HomePage() {
  return (
    <section className="home-page">
      <div className="home-hero">
        <h1>Git Learning Game</h1>
        <p className="home-tagline">Learn git by actually using it.</p>
        <div className="home-cta-group">
          <Link to="/learn" className="btn btn-primary">
            Start Learning
          </Link>
          <Link to="/what-is-git" className="btn btn-secondary">
            What is git?
          </Link>
        </div>
      </div>
    </section>
  )
}

export default HomePage
