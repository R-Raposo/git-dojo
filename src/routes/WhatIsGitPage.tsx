import { useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import CommitGraph from '../components/CommitGraph/CommitGraph'
import { WHAT_IS_GIT_DEMO_FRAMES } from './whatIsGitDemoFixtures'
import './WhatIsGitPage.css'

const FRAME_INTERVAL_MS = 2500

function WhatIsGitPage() {
  const [frameIndex, setFrameIndex] = useState(0)

  useEffect(() => {
    const id = setInterval(() => {
      // flushSync forces a synchronous commit here so vi.advanceTimersByTime's
      // fake-timer assertions see the update immediately (see WhatIsGitPage.test.tsx).
      flushSync(() => {
        setFrameIndex(
          (current) => (current + 1) % WHAT_IS_GIT_DEMO_FRAMES.length,
        )
      })
    }, FRAME_INTERVAL_MS)
    return () => clearInterval(id)
  }, [])

  return (
    <section className="what-is-git-page">
      <h1>What is git?</h1>
      <div className="what-is-git-columns">
        <div className="what-is-git-copy">
          <section>
            <h2>Version control, in one sentence</h2>
            <p>
              Git records snapshots of your project over time, called
              commits, so you can always go back, compare, or branch off from
              any of them.
            </p>
          </section>
          <section>
            <h2>Why it matters</h2>
            <p>
              Working alone or with a team, git lets you experiment on a
              separate line of history — a branch — without risking the
              version everyone else relies on, then weave your changes back
              in when they're ready.
            </p>
          </section>
          <section>
            <h2>What this game teaches</h2>
            <p>
              Every lesson pairs a real git command with a hands-on
              challenge, building up from saving your first commit to
              collaborating over a shared remote.
            </p>
          </section>
        </div>
        <div className="what-is-git-demo">
          <CommitGraph repoState={WHAT_IS_GIT_DEMO_FRAMES[frameIndex]} />
        </div>
      </div>
    </section>
  )
}

export default WhatIsGitPage
