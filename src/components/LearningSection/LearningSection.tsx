import { Link } from 'react-router-dom'
import { UNITS } from '../../lesson-content'
import HomeSection from '../HomeSection/HomeSection'
import './LearningSection.css'

interface LearningSectionProps {
  /** Anchor id, so the page can link and scroll to this section. */
  id: string
}

function LearningSection({ id }: LearningSectionProps) {
  return (
    <HomeSection id={id} title="Learn by doing">
      <div className="home-section-columns home-section-columns-flipped">
        <div className="home-section-copy">
          <section className="home-reveal home-reveal-1">
            <h3>Units that build on each other</h3>
            <p>
              Lessons are grouped into units, from saving your first commit to
              rewriting history. Start at the beginning, or jump straight to the
              part you need.
            </p>
          </section>
          <section className="home-reveal home-reveal-2">
            <h3>Learn it, then apply it</h3>
            <p>
              Each lesson explains one concept and guides you through it step by
              step. Most then give you a challenge, where you apply what you
              learned without the guide.
            </p>
          </section>
          <section className="home-reveal home-reveal-3">
            <h3>Tools to practice with</h3>
            <p>
              You type real git commands in a terminal, edit files in a file
              explorer, and watch the git graph change as you work. It all runs
              in your browser, with nothing to install.
            </p>
          </section>
        </div>
        <div className="home-section-panel home-reveal home-reveal-2">
          <ol className="learning-units">
            {UNITS.map((unit) => (
              <li key={unit.id}>
                <span className="learning-unit-title">{unit.title}</span>{' '}
                <span className="learning-unit-count">
                  {unit.lessons.length} lessons
                </span>{' '}
                <span className="learning-unit-tagline">{unit.tagline}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
      <div className="home-section-next home-reveal home-reveal-4">
        <Link to="/learn" className="btn btn-primary">
          Start Learning
        </Link>
      </div>
    </HomeSection>
  )
}

export default LearningSection
