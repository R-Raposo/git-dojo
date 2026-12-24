import { useId, useState } from 'react'
import { useParams } from 'react-router-dom'
import CommandLine from '../components/CommandLine/CommandLine'
import CommandReferenceList from '../components/CommandReference/CommandReferenceList'
import CommandReferenceToggle from '../components/CommandReference/CommandReferenceToggle'
import FileExplorer from '../components/FileExplorer/FileExplorer'
import InlineMarkup from '../components/InlineMarkup/InlineMarkup'
import LessonActionLink from '../components/LessonActionLink/LessonActionLink'
import InspectableCommitGraph from '../components/InspectableCommitGraph/InspectableCommitGraph'
import MobileTabs from '../components/MobileTabs/MobileTabs'
import ResizablePanels from '../components/ResizablePanels/ResizablePanels'
import Terminal from '../components/Terminal/Terminal'
import { useIsMobile } from '../hooks/useIsMobile'
import { createEmptyRepo } from '../git-engine'
import type { FileTree, RepoState } from '../git-engine'
import { getCommandReference, LESSONS, THIS_LESSON_SECTION } from '../lesson-content'
import type { ConceptLesson } from '../lesson-content'
import { markLessonComplete } from '../progress'
import { advanceWalkthrough, validateGoalState } from '../validation'
import type { ExecuteResult, ParsedCommand } from '../command-parser'
import './LessonPage.css'

const DEFAULT_OPEN_REFERENCE_SECTIONS = [THIS_LESSON_SECTION]

type LessonPhase = 'walkthrough' | 'walkthroughComplete' | 'challenge' | 'complete'

interface LessonPageProps {
  startInChallenge?: boolean
}

function LessonPage({ startInChallenge = false }: LessonPageProps) {
  const { lessonId } = useParams<{ lessonId: string }>()
  const maybeLesson = lessonId ? LESSONS[lessonId] : undefined
  const startInChallengeReady = startInChallenge && maybeLesson?.challenge !== undefined
  const isMobile = useIsMobile()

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
  const [showCommands, setShowCommands] = useState(false)
  const commandsId = useId()

  if (!maybeLesson) {
    return (
      <section>
        <h1>Lesson not found</h1>
        <p>There is no lesson with id "{lessonId}".</p>
        <LessonActionLink to="/learn" icon="back">
          Back to units
        </LessonActionLink>
      </section>
    )
  }

  const lesson: ConceptLesson = maybeLesson

  if (startInChallenge && !lesson.challenge) {
    return (
      <section>
        <h1>{lesson.title}</h1>
        <p>No challenge for this lesson.</p>
        <LessonActionLink to="/learn" icon="back">
          Back to units
        </LessonActionLink>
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

  function handleWorkingDirectoryChange(next: FileTree) {
    setRepoState((previous) => ({ ...previous, workingDirectory: next }))
  }

  function handleStartChallenge() {
    if (!lesson.challenge) {
      return
    }
    setPhase('challenge')
    setRepoState(lesson.challenge.startingState)
    setTerminalResetKey((key) => key + 1)
  }

  const referenceGroups = getCommandReference(lesson.id)

  const lessonContent = (
    <div className="lesson-page-content">
      <p>
        <InlineMarkup text={lesson.explainer.explainerText} />
      </p>
      {phase === 'walkthrough' && (
        <div>
          <h2>Walkthrough</h2>
          <p>
            <InlineMarkup text={lesson.walkthrough[walkthroughStepIndex].narration} />
          </p>
          <CommandLine command={lesson.walkthrough[walkthroughStepIndex].command} />
        </div>
      )}
      {phase === 'walkthroughComplete' && lesson.challenge && (
        <div>
          <h2>Walkthrough Complete!</h2>
          <p>
            <InlineMarkup text={lesson.challenge.walkthroughCompleteText} />
          </p>
          <button type="button" className="btn btn-primary" onClick={handleStartChallenge}>
            Start Challenge
          </button>
        </div>
      )}
      {phase === 'challenge' && lesson.challenge && (
        <div>
          <div className="lesson-page-challenge-heading">
            <h2>Your Challenge</h2>
            {referenceGroups.length > 0 && (
              <CommandReferenceToggle
                isOpen={showCommands}
                panelId={commandsId}
                onToggle={() => setShowCommands((shown) => !shown)}
              />
            )}
          </div>
          <p>
            <InlineMarkup text={lesson.challenge.promptText} />
          </p>
          <div id={commandsId} hidden={!showCommands}>
            <CommandReferenceList
              groups={referenceGroups}
              openSections={
                lesson.challenge.openReferenceSections ?? DEFAULT_OPEN_REFERENCE_SECTIONS
              }
            />
          </div>
        </div>
      )}
      {phase === 'complete' && <h2>Lesson Complete!</h2>}
      <div className="lesson-page-actions">
        {phase === 'walkthrough' && lesson.challenge && (
          <LessonActionLink to={`/learn/${lesson.id}/challenge`} icon="forward">
            Skip to Challenge
          </LessonActionLink>
        )}
        <LessonActionLink to="/learn" icon="back">
          Back to units
        </LessonActionLink>
      </div>
    </div>
  )

  const explorerElement = (
    <FileExplorer
      key={terminalResetKey}
      workingDirectory={repoState.workingDirectory}
      onWorkingDirectoryChange={handleWorkingDirectoryChange}
      readOnly={!lesson.allowsFileEditing}
    />
  )

  const terminalElement = (
    <Terminal
      key={terminalResetKey}
      repoState={repoState}
      onRepoStateChange={setRepoState}
      onCommandExecuted={handleCommandExecuted}
    />
  )

  const graphElement = (
    <div className="lesson-page-graph">
      <InspectableCommitGraph repoState={repoState} />
    </div>
  )

  if (isMobile) {
    return (
      <section className="lesson-page lesson-page-mobile">
        <header className="lesson-page-header">
          <h1>{lesson.title}</h1>
          <p className="lesson-page-goal">
            <InlineMarkup text={lesson.explainer.metaphorText} />
          </p>
        </header>
        <MobileTabs
          defaultTabId="lesson"
          tabs={[
            { id: 'lesson', label: 'Lesson', content: lessonContent },
            {
              id: 'workspace',
              label: 'Workspace',
              content: (
                <div className="lesson-page-workspace-mobile">
                  <div className="lesson-page-workspace-mobile-explorer">{explorerElement}</div>
                  <div className="lesson-page-workspace-mobile-terminal">{terminalElement}</div>
                </div>
              ),
            },
            { id: 'graph', label: 'Graph', content: graphElement },
          ]}
        />
      </section>
    )
  }

  return (
    <section className="lesson-page">
      <ResizablePanels
        dividerLabel="Resize lesson panel and commit graph columns"
        defaultFirstPercent={70}
        minFirstPercent={65}
        first={
          <div className="lesson-page-left-group">
            <header className="lesson-page-header">
              <h1>{lesson.title}</h1>
              <p className="lesson-page-goal">
                <InlineMarkup text={lesson.explainer.metaphorText} />
              </p>
            </header>
            <ResizablePanels
              dividerLabel="Resize lesson content and terminal columns"
              maxFirstPercent={60}
              first={lessonContent}
              second={
                <div className="lesson-page-terminal">
                  <ResizablePanels
                    orientation="vertical"
                    dividerLabel="Resize file explorer and terminal rows"
                    defaultFirstPercent={35}
                    first={explorerElement}
                    second={terminalElement}
                  />
                </div>
              }
            />
          </div>
        }
        second={graphElement}
      />
    </section>
  )
}

export default LessonPage
