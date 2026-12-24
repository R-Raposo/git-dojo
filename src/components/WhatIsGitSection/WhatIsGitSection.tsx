import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Link } from 'react-router-dom'
import CommitGraph from '../CommitGraph/CommitGraph'
import FileExplorer from '../FileExplorer/FileExplorer'
import HomeSection from '../HomeSection/HomeSection'
import {
  WHAT_IS_GIT_DEMO_FRAMES,
  WHAT_IS_GIT_GRAPH_WINDOW,
} from './whatIsGitDemoFixtures'
import './WhatIsGitSection.css'

const LAST_FRAME_INDEX = WHAT_IS_GIT_DEMO_FRAMES.length - 1

interface WhatIsGitSectionProps {
  /** Anchor id, so the page can link and scroll to this section. */
  id: string
}

function WhatIsGitSection({ id }: WhatIsGitSectionProps) {
  const backButtonRef = useRef<HTMLButtonElement>(null)
  const nextButtonRef = useRef<HTMLButtonElement>(null)
  const [frameIndex, setFrameIndex] = useState(0)
  const frame = WHAT_IS_GIT_DEMO_FRAMES[frameIndex]

  function showFrame(index: number) {
    // Commit synchronously so the buttons for the new frame exist below.
    flushSync(() => setFrameIndex(index))
    // The clicked button disappears at either end; hand focus to the one that
    // remains so keyboard users don't lose their place.
    if (index === LAST_FRAME_INDEX) backButtonRef.current?.focus()
    if (index === 0) nextButtonRef.current?.focus()
  }

  return (
    <HomeSection id={id} title="What is git?">
      <div className="home-section-columns">
        <div className="home-section-copy">
          <section className="home-reveal home-reveal-1">
            <h3>Version control, in one sentence</h3>
            <p>
              Git records snapshots of your project over time, called commits,
              so you can always go back, compare, or branch off from any of
              them.
            </p>
          </section>
          <section className="home-reveal home-reveal-2">
            <h3>Why it matters</h3>
            <p>
              Working alone or with a team, git lets you experiment on a
              separate line of history — a branch — without risking the version
              everyone else relies on, then weave your changes back in when
              they're ready.
            </p>
          </section>
          <section className="home-reveal home-reveal-3">
            <h3>Is git the same as GitHub?</h3>
            <p>
              No. Git is the tool that runs on your computer and tracks your
              work. GitHub is a website that hosts git projects, so people can
              share them and work on them together.
            </p>
          </section>
        </div>
        <div className="home-section-panel home-reveal home-reveal-2">
          <p className="what-is-git-demo-caption" aria-live="polite">
            {frame.caption}
          </p>
          <div className="what-is-git-demo-stage">
            {'files' in frame ? (
              <FileExplorer
                workingDirectory={frame.files}
                onWorkingDirectoryChange={() => {}}
                readOnly
                showControls={false}
              />
            ) : (
              <CommitGraph
                repoState={frame.repoState}
                horizontalWindow={WHAT_IS_GIT_GRAPH_WINDOW}
              />
            )}
          </div>
          <div className="what-is-git-demo-controls">
            {frameIndex > 0 && (
              <button
                ref={backButtonRef}
                type="button"
                className="btn btn-secondary"
                onClick={() => showFrame(frameIndex - 1)}
              >
                <span aria-hidden="true">←</span> Back
              </button>
            )}
            {frameIndex < LAST_FRAME_INDEX && (
              <button
                ref={nextButtonRef}
                type="button"
                className="btn btn-secondary what-is-git-demo-next"
                onClick={() => showFrame(frameIndex + 1)}
              >
                Next <span aria-hidden="true">→</span>
              </button>
            )}
          </div>
        </div>
      </div>
      <div className="home-section-next home-reveal home-reveal-4">
        <p>
          The lessons teach it one command at a time, from your first commit to
          working with others.
        </p>
        <Link to="/learn" className="btn btn-primary">
          Start Learning
        </Link>
      </div>
    </HomeSection>
  )
}

export default WhatIsGitSection
