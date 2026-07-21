import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import CommitGraph from '../components/CommitGraph/CommitGraph'
import Terminal from '../components/Terminal/Terminal'
import { createEmptyRepo } from '../git-engine'
import type { RepoState } from '../git-engine'
import { LESSONS } from '../lesson-content'
import type { ConceptLesson } from '../lesson-content'
import { markLessonComplete } from '../progress'
import { advanceWalkthrough, validateGoalState } from '../validation'
import type { ExecuteResult, ParsedCommand } from '../command-parser'

type LessonPhase = 'walkthrough' | 'walkthroughComplete' | 'challenge' | 'complete'

interface LessonPageProps {
  startInChallenge?: boolean
}

function LessonPage({ startInChallenge = false }: LessonPageProps) {
  const { worldId, lessonId } = useParams<{ worldId: string; lessonId: string }>()
  const maybeLesson = lessonId ? LESSONS[lessonId] : undefined
  const startInChallengeReady = startInChallenge && maybeLesson?.challenge !== undefined

  const [repoState, setRepoState] = useState<RepoState>(() => {
    if (startInChallengeReady) {
      return maybeLesson!.challenge!.startingState
    }
    return maybeLesson?.walkthroughStartingState ?? createEmptyRepo()
  })
  const [phase, setPhase] = useState<LessonPhase>(
    startInChallengeReady ? 'challenge' : 'walkthrough',
  )
  const [walkthroughStepIndex, setWalkthroughStepIndex] = useState(0)
  const [terminalResetKey, setTerminalResetKey] = useState(0)

  if (!maybeLesson) {
    return (
      <section>
        <h1>Lesson not found</h1>
        <p>There is no lesson with id "{lessonId}".</p>
        <Link to="/">Back to worlds</Link>
      </section>
    )
  }

  const lesson: ConceptLesson = maybeLesson

  if (startInChallenge && !lesson.challenge) {
    return (
      <section>
        <h1>{lesson.title}</h1>
        <p>No challenge for this lesson.</p>
        <Link to="/">Back to worlds</Link>
      </section>
    )
  }

  function handleCommandExecuted(command: ParsedCommand, result: ExecuteResult) {
    if (phase === 'walkthrough') {
      const advance = advanceWalkthrough(
        lesson.walkthrough,
        walkthroughStepIndex,
        command,
        result.repoState !== repoState,
      )
      if (advance.outcome === 'matched') {
        setWalkthroughStepIndex(advance.nextStepIndex)
        if (advance.complete) {
          if (lesson.challenge) {
            setPhase('walkthroughComplete')
          } else {
            setPhase('complete')
            markLessonComplete(lesson.id)
          }
        }
      }
    } else if (phase === 'challenge' && lesson.challenge) {
      if (validateGoalState(result.repoState, lesson.challenge.target)) {
        setPhase('complete')
        markLessonComplete(lesson.id)
      }
    }
  }

  function handleStartChallenge() {
    if (!lesson.challenge) {
      return
    }
    setPhase('challenge')
    setRepoState(lesson.challenge.startingState)
    setTerminalResetKey((key) => key + 1)
  }

  return (
    <section>
      <h1>{lesson.title}</h1>
      <p>{lesson.explainer.explainerText}</p>
      <p>{lesson.explainer.metaphorText}</p>
      {phase === 'walkthrough' && (
        <div>
          <h2>Walkthrough</h2>
          <p>{lesson.walkthrough[walkthroughStepIndex].narration}</p>
          {lesson.challenge && (
            <Link to={`/world/${worldId}/lesson/${lesson.id}/challenge`}>
              Skip to Challenge
            </Link>
          )}
        </div>
      )}
      {phase === 'walkthroughComplete' && lesson.challenge && (
        <div>
          <h2>Walkthrough Complete!</h2>
          <p>{lesson.challenge.walkthroughCompleteText}</p>
          <button type="button" onClick={handleStartChallenge}>
            Start Challenge
          </button>
        </div>
      )}
      {phase === 'challenge' && lesson.challenge && (
        <div>
          <h2>Your Challenge</h2>
          <p>{lesson.challenge.promptText}</p>
        </div>
      )}
      {phase === 'complete' && <h2>Lesson Complete!</h2>}
      <Terminal
        key={terminalResetKey}
        repoState={repoState}
        onRepoStateChange={setRepoState}
        onCommandExecuted={handleCommandExecuted}
      />
      <CommitGraph repoState={repoState} />
      <Link to="/">Back to worlds</Link>
    </section>
  )
}

export default LessonPage
