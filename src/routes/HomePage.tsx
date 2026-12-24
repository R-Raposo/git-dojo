import { useEffect, useRef } from 'react'
import { Link, useLocation, useNavigationType } from 'react-router-dom'
import LearningSection from '../components/LearningSection/LearningSection'
import PlaygroundSection from '../components/PlaygroundSection/PlaygroundSection'
import SectionMap from '../components/SectionMap/SectionMap'
import type { MapSection } from '../components/SectionMap/SectionMap'
import WhatIsGitSection from '../components/WhatIsGitSection/WhatIsGitSection'
import { useSectionWheel } from '../hooks/useSectionWheel'
import './HomePage.css'

const WHAT_IS_GIT_ID = 'what-is-git'
const LEARNING_ID = 'learning'
const PLAYGROUND_ID = 'playground'

const SECTIONS: readonly MapSection[] = [
  { id: 'welcome', label: 'Welcome', to: '/' },
  { id: WHAT_IS_GIT_ID, label: 'What is git?', to: `#${WHAT_IS_GIT_ID}` },
  { id: LEARNING_ID, label: 'Learning', to: `#${LEARNING_ID}` },
  { id: PLAYGROUND_ID, label: 'Playground', to: `#${PLAYGROUND_ID}` },
]

const SECTION_IDS = SECTIONS.map(({ id }) => id)

function HomePage() {
  useSectionWheel(SECTION_IDS)
  const { hash, key } = useLocation()
  const navigationType = useNavigationType()
  const heroHeadingRef = useRef<HTMLHeadingElement>(null)
  const handledLocationKey = useRef<string | null>(null)

  // The URL hash decides which part of the page is in view: links to
  // "#what-is-git" slide to that section and links to "/" slide back to the top.
  useEffect(() => {
    if (handledLocationKey.current === key) return
    const isFirstLocation = handledLocationKey.current === null
    handledLocationKey.current = key

    // Arriving from another page (or a direct load) jumps straight there;
    // only movement within the page is animated.
    const reduceMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches
    const behavior = isFirstLocation || reduceMotion ? 'instant' : 'smooth'

    const target = SECTIONS.find(({ to }) => to === hash)
    if (target) {
      document.getElementById(target.id)?.scrollIntoView({ behavior })
      document
        .getElementById(`${target.id}-heading`)
        ?.focus({ preventScroll: true })
    } else if (navigationType !== 'POP') {
      // Back/forward/reload are left to the browser's own scroll restoration.
      window.scrollTo({ top: 0, behavior })
      if (!isFirstLocation) {
        heroHeadingRef.current?.focus({ preventScroll: true })
      }
    }
  }, [hash, key, navigationType])

  return (
    <>
      <section id="welcome" className="home-page fluid-scale">
        <div className="home-hero">
          <img
            src={`${import.meta.env.BASE_URL}gitdojo.png`}
            alt="GitDojo logo"
            className="home-logo"
          />
          <h1 ref={heroHeadingRef} tabIndex={-1}>
            GitDojo
          </h1>
          <p className="home-tagline">Learn git by actually using it.</p>
          <div className="home-cta-group">
            <Link to="/learn" className="btn btn-primary">
              Start Learning
            </Link>
            <Link to={`#${WHAT_IS_GIT_ID}`} className="btn btn-secondary">
              What is git?
            </Link>
          </div>
        </div>
      </section>
      <WhatIsGitSection id={WHAT_IS_GIT_ID} />
      <LearningSection id={LEARNING_ID} />
      <PlaygroundSection id={PLAYGROUND_ID} />
      <SectionMap sections={SECTIONS} />
    </>
  )
}

export default HomePage
