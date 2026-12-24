import { Link } from 'react-router-dom'
import CommitGraph from '../CommitGraph/CommitGraph'
import HomeSection from '../HomeSection/HomeSection'
import {
  PLAYGROUND_PREVIEW_AFTER,
  PLAYGROUND_PREVIEW_COMMANDS,
  PLAYGROUND_PREVIEW_WINDOW,
} from './playgroundPreview'
import './PlaygroundSection.css'

interface PlaygroundSectionProps {
  id: string
}

function PlaygroundSection({ id }: PlaygroundSectionProps) {
  return (
    <HomeSection id={id} title="A safe place to experiment">
      <div className="home-section-columns home-section-columns-flipped">
        <div className="home-section-copy">
          <section className="home-reveal home-reveal-1">
            <h3>Try anything</h3>
            <p>
              The playground is an empty project with a terminal and a file
              explorer. There are no steps to follow and no wrong answers, just
              every command this site teaches.
            </p>
          </section>
          <section className="home-reveal home-reveal-2">
            <h3>See what each command does</h3>
            <p>
              The commit graph redraws as you type, so you can watch a branch
              split off or a merge come together.
            </p>
          </section>
          <section className="home-reveal home-reveal-3">
            <h3>Break things on purpose</h3>
            <p>
              It's a simulated project in your browser, so nothing you do there
              can touch your real files. Made a mess? Press Reset and start
              again.
            </p>
          </section>
        </div>
        <div className="home-section-panel home-reveal home-reveal-2">
          <ol className="playground-preview-commands">
            {PLAYGROUND_PREVIEW_COMMANDS.map((command) => (
              <li key={command}>{command}</li>
            ))}
          </ol>
          <CommitGraph
            repoState={PLAYGROUND_PREVIEW_AFTER}
            horizontalWindow={PLAYGROUND_PREVIEW_WINDOW}
          />
        </div>
      </div>
      <div className="home-section-next home-reveal home-reveal-4">
        <Link to="/playground" className="btn btn-primary">
          Open the Playground
        </Link>
      </div>
    </HomeSection>
  )
}

export default PlaygroundSection
