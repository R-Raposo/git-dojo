# Command Reference Panel Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a player open an in-panel list of every command taught so far while working on a lesson challenge (issue #37).

**Architecture:** Each `ConceptLesson` carries its own authored `commandReference` entries. A pure helper, `getCommandReference(lessonId)`, walks the `UNITS` registry and splits them into this lesson's and earlier lessons' commands. A presentational `CommandReference` component renders the two groups behind a toggle, and `LessonPage` mounts it only in the challenge phase.

**Tech Stack:** React 19, TypeScript (strict), Vite, Vitest + React Testing Library, plain CSS with custom-property tokens.

**Spec:** `docs/superpowers/specs/2026-12-22-command-reference-panel-design.md`

## Global Constraints

- No changes to `src/git-engine/`, `src/command-parser/`, `src/validation/`, or `src/progress/`.
- No command gating: `Terminal` keeps accepting every supported command.
- No new dependencies.
- The list is closed by default, shown only during `phase === 'challenge'`, and never lists a command first taught in a later lesson.
- One syntax form per entry; placeholders are `<like-this>`; no `[optional]` notation; no backticks in `syntax`.
- A `syntax` repeated across lessons must keep an identical `summary`.
- Button copy is exactly "Show commands" / "Hide commands"; group headings are exactly "This lesson" / "Earlier lessons".
- Colors, fonts, and spacing use existing tokens from `src/index.css`.
- Never commit on `main`. Commit messages use Conventional Commits.
- Run `pnpm install` once first if `node_modules` is missing. If `node`/`pnpm` are not found, see the PATH fix in `.claude/skills/verify/SKILL.md`.

## File Structure

| File | Responsibility |
| --- | --- |
| `src/lesson-content/types.ts` (modify) | `CommandReferenceEntry` type; required `ConceptLesson.commandReference` |
| `src/lesson-content/lessons/*Lesson.ts` (modify, 23 files) | Authored entries |
| `src/lesson-content/commandReferenceContent.test.ts` (create) | Integrity checks over all authored entries |
| `src/lesson-content/commandReference.ts` + `.test.ts` (create) | Registry lookup, grouping, deduplication |
| `src/lesson-content/index.ts` (modify) | Barrel exports |
| `src/components/CommandReference/CommandReference.{tsx,css,test.tsx}` (create) | Toggle and list rendering |
| `src/routes/LessonPage.tsx` + `.test.tsx` (modify) | Mounts the component in the challenge phase |
| `CLAUDE.md` (modify) | Records the feature, drops #37 from known gaps |

---

### Task 1: Lesson schema and authored entries

**Files:**
- Modify: `src/lesson-content/types.ts`, `src/lesson-content/index.ts`
- Modify: all 23 `src/lesson-content/lessons/*Lesson.ts`
- Modify (fixtures): `src/lesson-content/units.test.ts`, `src/routes/LessonPage.test.tsx`, `src/routes/UnitListPage.test.tsx`
- Test: `src/lesson-content/commandReferenceContent.test.ts`

**Interfaces:**
- Consumes: `UNITS` from `./units`; `parseCommand(input)` from `../command-parser`, returning `{ ok: true, command } | { ok: false, error }`.
- Produces: `interface CommandReferenceEntry { syntax: string; summary: string }` and `ConceptLesson.commandReference: CommandReferenceEntry[]`, with the type exported from the barrel.

- [ ] **Step 1: Write the failing content test**

Create `src/lesson-content/commandReferenceContent.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { parseCommand } from '../command-parser'
import { UNITS } from './units'

const lessons = UNITS.flatMap((unit) => unit.lessons)

describe.each(lessons.map((lesson) => [lesson.id, lesson] as const))(
  'commandReference content: %s',
  (_id, lesson) => {
    it('lists only syntax the game actually supports', () => {
      for (const { syntax } of lesson.commandReference) {
        const result = parseCommand(syntax.replace(/<[^>]+>/g, 'sample'))
        expect(result.ok, result.ok ? undefined : `${syntax}: ${result.error}`).toBe(true)
      }
    })

    it('has no duplicate syntax and no empty summary', () => {
      const syntaxes = lesson.commandReference.map((entry) => entry.syntax)
      expect(new Set(syntaxes).size).toBe(syntaxes.length)
      for (const { summary } of lesson.commandReference) {
        expect(summary.trim()).not.toBe('')
      }
    })
  },
)

describe('commandReference content across lessons', () => {
  it('describes a repeated command identically everywhere', () => {
    const summaries = new Map<string, string>()
    for (const { syntax, summary } of lessons.flatMap((lesson) => lesson.commandReference)) {
      expect(summary, syntax).toBe(summaries.get(syntax) ?? summary)
      summaries.set(syntax, summary)
    }
  })
})
```

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm exec vitest run src/lesson-content/commandReferenceContent.test.ts`
Expected: FAIL, because `lesson.commandReference` is undefined ("not iterable" / "Cannot read properties of undefined").

- [ ] **Step 3: Add the type**

In `src/lesson-content/types.ts`, add above `ConceptLesson`:

```ts
export interface CommandReferenceEntry {
  /** Placeholder syntax without backticks, e.g. `git restore --staged <file>`. */
  syntax: string
  /** One line saying what it does. May contain backtick inline markup. */
  summary: string
}
```

In `ConceptLesson`, add directly after `explainer: LessonExplainer`:

```ts
  /**
   * Commands this lesson introduces, shown in the on-demand reference during
   * its own and later challenges. Empty when it teaches no new command.
   */
  commandReference: CommandReferenceEntry[]
```

In `src/lesson-content/index.ts`, add `CommandReferenceEntry,` to the existing `export type { ... } from './types'` list.

- [ ] **Step 4: Author the entries**

In each lesson file, insert the block below immediately before the one line starting with `  walkthroughStartingState` inside the exported lesson object (two-space indent; not the module-level `const`).

`gitInitLesson.ts`:

```ts
  commandReference: [
    { syntax: 'git init', summary: 'Turn the current folder into a repository.' },
  ],
```

`gitAddLesson.ts`:

```ts
  commandReference: [
    { syntax: 'git add <file>', summary: 'Stage one file for the next commit.' },
    { syntax: 'git add .', summary: 'Stage every change at once.' },
    {
      syntax: 'git restore --staged <file>',
      summary: 'Unstage a file, keeping your edits.',
    },
    {
      syntax: 'git status',
      summary: "Show what's staged, changed, and untracked.",
    },
  ],
```

`gitCommitLesson.ts`:

```ts
  commandReference: [
    {
      syntax: 'git commit -m "<message>"',
      summary: 'Save everything staged as a new commit.',
    },
    {
      syntax: 'git log',
      summary: 'List the commits that led to where you are.',
    },
  ],
```

`gitStatusLesson.ts`:

```ts
  commandReference: [
    {
      syntax: 'git status',
      summary: "Show what's staged, changed, and untracked.",
    },
  ],
```

`gitignoreLesson.ts`:

```ts
  commandReference: [],
```

`gitLogLesson.ts`:

```ts
  commandReference: [
    {
      syntax: 'git log',
      summary: 'List the commits that led to where you are.',
    },
  ],
```

`gitDiffLesson.ts`:

```ts
  commandReference: [
    { syntax: 'git diff', summary: "Show changes you haven't staged yet." },
  ],
```

`gitCommitAmendLesson.ts`:

```ts
  commandReference: [
    {
      syntax: 'git commit --amend -m "<message>"',
      summary: 'Replace the last commit, adding anything staged.',
    },
  ],
```

`gitTagLesson.ts`:

```ts
  commandReference: [
    { syntax: 'git tag', summary: 'List all tags.' },
    {
      syntax: 'git tag <name>',
      summary: 'Put a permanent label on the current commit.',
    },
  ],
```

`gitBranchLesson.ts`:

```ts
  commandReference: [
    { syntax: 'git branch', summary: 'List branches and mark the current one.' },
    {
      syntax: 'git branch <name>',
      summary: 'Create a branch here without switching to it.',
    },
  ],
```

`gitCheckoutLesson.ts`:

```ts
  commandReference: [
    { syntax: 'git checkout <branch>', summary: 'Switch to another branch.' },
    {
      syntax: 'git checkout -b <name>',
      summary: 'Create a branch and switch to it.',
    },
    {
      syntax: 'git switch <branch>',
      summary: 'Switch branches (the newer spelling).',
    },
    {
      syntax: 'git switch -c <name>',
      summary: 'Create a branch and switch to it (the newer spelling).',
    },
  ],
```

`gitDetachedHeadLesson.ts`:

```ts
  commandReference: [
    {
      syntax: 'git checkout <commit>',
      summary: 'Visit a commit directly, detached from any branch.',
    },
  ],
```

`gitMergeLesson.ts`:

```ts
  commandReference: [
    {
      syntax: 'git merge <branch>',
      summary: "Bring another branch's work into this one.",
    },
    { syntax: 'git merge --abort', summary: 'Cancel a conflicted merge.' },
    {
      syntax: 'git checkout --ours <file>',
      summary: "Resolve a conflict with your branch's version.",
    },
    {
      syntax: 'git checkout --theirs <file>',
      summary: 'Resolve a conflict with the incoming version.',
    },
  ],
```

`gitBranchCleanupLesson.ts`:

```ts
  commandReference: [
    {
      syntax: 'git branch -d <name>',
      summary: "Delete a branch that's already merged.",
    },
    {
      syntax: 'git branch -D <name>',
      summary: "Delete a branch even if it isn't merged.",
    },
    { syntax: 'git branch -m <old-name> <new-name>', summary: 'Rename a branch.' },
  ],
```

`gitRemoteLesson.ts`:

```ts
  commandReference: [
    { syntax: 'git remote', summary: "List the remotes you've registered." },
    {
      syntax: 'git remote add <name> <url>',
      summary: 'Register a remote under a name.',
    },
  ],
```

`gitCloneLesson.ts`:

```ts
  commandReference: [
    { syntax: 'git clone', summary: "Copy the remote's whole history here." },
  ],
```

`gitPushLesson.ts`:

```ts
  commandReference: [
    {
      syntax: 'git push',
      summary: "Send your branch's new commits to the remote.",
    },
  ],
```

`gitPushDeleteLesson.ts`:

```ts
  commandReference: [
    {
      syntax: 'git push origin --delete <branch>',
      summary: 'Delete a branch on the remote.',
    },
  ],
```

`gitPullLesson.ts`:

```ts
  commandReference: [
    {
      syntax: 'git pull',
      summary: 'Fetch from the remote and merge into your branch.',
    },
  ],
```

`gitFetchLesson.ts`:

```ts
  commandReference: [
    {
      syntax: 'git fetch',
      summary: "Download the remote's news without merging it.",
    },
    {
      syntax: 'git merge origin/main',
      summary: 'Merge what you fetched into your branch.',
    },
  ],
```

`gitResetLesson.ts`:

```ts
  commandReference: [
    {
      syntax: 'git reset --soft <commit>',
      summary: 'Move the branch back; keep changes staged.',
    },
    {
      syntax: 'git reset --mixed <commit>',
      summary: 'Move the branch back; unstage but keep changes.',
    },
    {
      syntax: 'git reset --hard <commit>',
      summary: 'Move the branch back and discard changes.',
    },
  ],
```

`gitRevertLesson.ts`:

```ts
  commandReference: [
    {
      syntax: 'git revert <commit>',
      summary: 'Add a new commit that undoes an earlier one.',
    },
  ],
```

`gitCherryPickLesson.ts`:

```ts
  commandReference: [
    {
      syntax: 'git cherry-pick <commit>',
      summary: 'Copy one commit onto the current branch.',
    },
  ],
```

- [ ] **Step 5: Update the test fixtures**

Add `commandReference: [],` immediately before the `walkthroughStartingState` property in each of these five fixtures:

- `src/lesson-content/units.test.ts`: the object returned by `makeLesson`
- `src/routes/UnitListPage.test.tsx`: `unit2Lesson`
- `src/routes/LessonPage.test.tsx`: `challengeLesson`, `commitStepLesson`, `fileEditingLesson`

- [ ] **Step 6: Verify tests and types**

Run: `pnpm exec vitest run src/lesson-content src/routes`
Expected: PASS.

Run: `pnpm exec tsc -b`
Expected: exit 0. An error about a missing `commandReference` names a file you skipped.

- [ ] **Step 7: Commit**

```bash
git add src/lesson-content src/routes/LessonPage.test.tsx src/routes/UnitListPage.test.tsx
git commit -m "feat: author command reference entries for every lesson" -m "Refs: #37"
```

---

### Task 2: `getCommandReference` lookup helper

**Files:**
- Create: `src/lesson-content/commandReference.ts`
- Modify: `src/lesson-content/index.ts`
- Test: `src/lesson-content/commandReference.test.ts`

**Interfaces:**
- Consumes: `CommandReferenceEntry` (Task 1); `Unit` and `UNITS` from `./units`.
- Produces: `interface CommandReferenceGroups { current: CommandReferenceEntry[]; earlier: CommandReferenceEntry[] }` and `getCommandReference(lessonId: string, units?: Unit[]): CommandReferenceGroups`, both exported from the barrel.

- [ ] **Step 1: Write the failing tests**

Create `src/lesson-content/commandReference.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { createEmptyRepo } from '../git-engine'
import { getCommandReference } from './commandReference'
import type { CommandReferenceEntry, ConceptLesson } from './types'
import type { Unit } from './units'

function entry(syntax: string, summary = `About ${syntax}`): CommandReferenceEntry {
  return { syntax, summary }
}

function makeLesson(
  id: string,
  unitId: string,
  commandReference: CommandReferenceEntry[],
): ConceptLesson {
  return {
    id,
    unitId,
    title: id,
    commandName: 'init',
    explainer: { explainerText: 'Explainer.', metaphorText: 'Metaphor.' },
    commandReference,
    walkthroughStartingState: createEmptyRepo(),
    walkthrough: [
      { narration: 'Run init.', command: 'git init', accepted: [{ type: 'init' }] },
    ],
  }
}

const units: Unit[] = [
  {
    id: 'u1',
    title: 'One',
    tagline: 'One.',
    lessons: [
      makeLesson('first', 'u1', [entry('git init')]),
      makeLesson('second', 'u1', [entry('git add .'), entry('git status', 'First wording')]),
    ],
  },
  {
    id: 'u2',
    title: 'Two',
    tagline: 'Two.',
    lessons: [
      makeLesson('third', 'u2', [entry('git status', 'Second wording')]),
      makeLesson('fourth', 'u2', [entry('git log')]),
      makeLesson('fifth', 'u2', [entry('git diff')]),
    ],
  },
]

describe('getCommandReference', () => {
  it('returns no earlier commands for the first lesson', () => {
    expect(getCommandReference('first', units)).toEqual({
      current: [entry('git init')],
      earlier: [],
    })
  })

  it('lists earlier commands in teaching order across units, without later ones', () => {
    const { current, earlier } = getCommandReference('fourth', units)
    expect(current).toEqual([entry('git log')])
    expect(earlier.map((e) => e.syntax)).toEqual(['git init', 'git add .', 'git status'])
  })

  it('keeps the first occurrence when earlier lessons repeat a command', () => {
    const { earlier } = getCommandReference('fourth', units)
    expect(earlier).toContainEqual(entry('git status', 'First wording'))
    expect(earlier).not.toContainEqual(entry('git status', 'Second wording'))
  })

  it("omits a command from earlier when it is one of this lesson's own", () => {
    const { current, earlier } = getCommandReference('third', units)
    expect(current).toEqual([entry('git status', 'Second wording')])
    expect(earlier.map((e) => e.syntax)).toEqual(['git init', 'git add .'])
  })

  it('returns two empty groups for an unknown lesson id', () => {
    expect(getCommandReference('nope', units)).toEqual({ current: [], earlier: [] })
  })

  it('defaults to the real registry, without revealing --amend in the commit lesson', () => {
    const { current, earlier } = getCommandReference('git-commit')
    expect(current.map((e) => e.syntax)).toContain('git commit -m "<message>"')
    expect(earlier.map((e) => e.syntax)).toContain('git add .')
    expect([...current, ...earlier].some((e) => e.syntax.includes('--amend'))).toBe(false)
  })
})
```

- [ ] **Step 2: Run them to verify they fail**

Run: `pnpm exec vitest run src/lesson-content/commandReference.test.ts`
Expected: FAIL, cannot resolve `./commandReference`.

- [ ] **Step 3: Implement the helper**

Create `src/lesson-content/commandReference.ts`:

```ts
import type { CommandReferenceEntry } from './types'
import { UNITS } from './units'
import type { Unit } from './units'

export interface CommandReferenceGroups {
  current: CommandReferenceEntry[]
  earlier: CommandReferenceEntry[]
}

/**
 * Commands to offer as reference in a lesson: its own, and those taught by
 * every lesson before it in registry order (not the player's progress).
 */
export function getCommandReference(
  lessonId: string,
  units: Unit[] = UNITS,
): CommandReferenceGroups {
  const lessons = units.flatMap((unit) => unit.lessons)
  const lessonIndex = lessons.findIndex((lesson) => lesson.id === lessonId)
  if (lessonIndex === -1) {
    return { current: [], earlier: [] }
  }

  const current = lessons[lessonIndex].commandReference
  const seen = new Set(current.map((entry) => entry.syntax))
  const earlier: CommandReferenceEntry[] = []
  for (const lesson of lessons.slice(0, lessonIndex)) {
    for (const entry of lesson.commandReference) {
      if (seen.has(entry.syntax)) continue
      seen.add(entry.syntax)
      earlier.push(entry)
    }
  }
  return { current, earlier }
}
```

Append to `src/lesson-content/index.ts`:

```ts
export type { CommandReferenceGroups } from './commandReference'
export { getCommandReference } from './commandReference'
```

- [ ] **Step 4: Run them to verify they pass**

Run: `pnpm exec vitest run src/lesson-content/commandReference.test.ts`
Expected: PASS, 6 tests.

- [ ] **Step 5: Commit**

```bash
git add src/lesson-content/commandReference.ts src/lesson-content/commandReference.test.ts src/lesson-content/index.ts
git commit -m "feat: look up commands taught up to a lesson" -m "Refs: #37"
```

---

### Task 3: `CommandReference` component

**Files:**
- Create: `src/components/CommandReference/CommandReference.tsx`
- Create: `src/components/CommandReference/CommandReference.css`
- Test: `src/components/CommandReference/CommandReference.test.tsx`

**Interfaces:**
- Consumes: `CommandReferenceEntry` from `../../lesson-content` (Task 1); the existing `InlineMarkup` component (`{ text: string }`).
- Produces: default export `CommandReference({ current, earlier }: { current: CommandReferenceEntry[]; earlier: CommandReferenceEntry[] })`.

- [ ] **Step 1: Write the failing tests**

Create `src/components/CommandReference/CommandReference.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import CommandReference from './CommandReference'

const current = [{ syntax: 'git merge <branch>', summary: 'Merge a branch.' }]
const earlier = [{ syntax: 'git add .', summary: 'Stage it, then `git commit`.' }]

describe('CommandReference', () => {
  it('starts closed', () => {
    render(<CommandReference current={current} earlier={earlier} />)

    expect(screen.getByRole('button', { name: 'Show commands' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
    expect(screen.getByText('git merge <branch>')).not.toBeVisible()
  })

  it('opens and closes the panel it controls', async () => {
    const user = userEvent.setup()
    render(<CommandReference current={current} earlier={earlier} />)

    await user.click(screen.getByRole('button', { name: 'Show commands' }))

    const button = screen.getByRole('button', { name: 'Hide commands' })
    const syntax = screen.getByText('git merge <branch>')
    expect(button).toHaveAttribute('aria-expanded', 'true')
    expect(syntax).toBeVisible()
    expect(document.getElementById(button.getAttribute('aria-controls')!)).toContainElement(
      syntax,
    )

    await user.click(button)

    expect(screen.getByRole('button', { name: 'Show commands' })).toBeInTheDocument()
    expect(syntax).not.toBeVisible()
  })

  it("shows this lesson's commands before earlier ones, with inline markup in summaries", async () => {
    const user = userEvent.setup()
    render(<CommandReference current={current} earlier={earlier} />)
    await user.click(screen.getByRole('button', { name: 'Show commands' }))

    expect(
      screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent),
    ).toEqual(['This lesson', 'Earlier lessons'])
    expect(screen.getByText('git commit').tagName).toBe('CODE')
  })

  it('omits an empty group along with its heading', async () => {
    const user = userEvent.setup()
    render(<CommandReference current={[]} earlier={earlier} />)
    await user.click(screen.getByRole('button', { name: 'Show commands' }))

    expect(screen.queryByText('This lesson')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Earlier lessons' })).toBeVisible()
  })

  it('renders nothing when there are no commands at all', () => {
    const { container } = render(<CommandReference current={[]} earlier={[]} />)
    expect(container).toBeEmptyDOMElement()
  })
})
```

- [ ] **Step 2: Run them to verify they fail**

Run: `pnpm exec vitest run src/components/CommandReference`
Expected: FAIL, cannot resolve `./CommandReference`.

- [ ] **Step 3: Implement the component**

Create `src/components/CommandReference/CommandReference.tsx`:

```tsx
import { useId, useState } from 'react'
import type { CommandReferenceEntry } from '../../lesson-content'
import InlineMarkup from '../InlineMarkup/InlineMarkup'
import './CommandReference.css'

interface CommandReferenceProps {
  current: CommandReferenceEntry[]
  earlier: CommandReferenceEntry[]
}

function CommandReference({ current, earlier }: CommandReferenceProps) {
  const [isOpen, setIsOpen] = useState(false)
  const panelId = useId()

  const groups = [
    { heading: 'This lesson', entries: current },
    { heading: 'Earlier lessons', entries: earlier },
  ].filter((group) => group.entries.length > 0)

  if (groups.length === 0) return null

  return (
    <div className="command-reference">
      <button
        type="button"
        className="btn btn-secondary"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => setIsOpen((open) => !open)}
      >
        {isOpen ? 'Hide commands' : 'Show commands'}
      </button>
      <div id={panelId} className="command-reference-panel" hidden={!isOpen}>
        {groups.map((group) => (
          <section key={group.heading}>
            <h3 className="command-reference-heading">{group.heading}</h3>
            <ul className="command-reference-list">
              {group.entries.map((entry) => (
                <li key={entry.syntax}>
                  <code className="command-reference-syntax">{entry.syntax}</code>
                  <span className="command-reference-summary">
                    <InlineMarkup text={entry.summary} />
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )
}

export default CommandReference
```

Create `src/components/CommandReference/CommandReference.css`. Do not set `display` on `.command-reference-panel`; it would override the `hidden` attribute.

```css
.command-reference {
  margin-top: var(--space-4);
}

.command-reference-panel {
  margin-top: var(--space-3);
  padding: var(--space-3);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: 0.375rem;
}

.command-reference-heading {
  margin: 0 0 var(--space-2);
  font-size: 0.875rem;
  color: var(--color-text-muted);
}

.command-reference-list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.command-reference-list li {
  margin-bottom: var(--space-3);
}

.command-reference-syntax {
  display: block;
  font-family: var(--font-code);
  overflow-wrap: anywhere;
}

.command-reference-summary {
  font-size: 0.875rem;
  color: var(--color-text-muted);
}
```

- [ ] **Step 4: Run them to verify they pass**

Run: `pnpm exec vitest run src/components/CommandReference`
Expected: PASS, 5 tests.

- [ ] **Step 5: Commit**

```bash
git add src/components/CommandReference
git commit -m "feat: add collapsible command reference component" -m "Refs: #37"
```

---

### Task 4: Show it in challenges, verify, and update docs

**Files:**
- Modify: `src/routes/LessonPage.tsx` (imports; the `phase === 'challenge'` block)
- Modify: `CLAUDE.md`
- Test: `src/routes/LessonPage.test.tsx`

**Interfaces:**
- Consumes: `getCommandReference(lessonId)` (Task 2); `CommandReference` (Task 3).
- Produces: nothing further.

- [ ] **Step 1: Write the failing tests**

In `src/routes/LessonPage.test.tsx`, add this block after the closing `})` of `describe('LessonPage', ...)`. It uses the real `git-remote` lesson because the file's fixture lessons are in `LESSONS` but not in `UNITS`, so they have no reference entries.

```tsx
describe('LessonPage command reference', () => {
  const addOrigin = 'git remote add origin https://cafe.example/menu.git{Enter}'
  const addSyntax = 'git remote add <name> <url>'

  it('is absent during the walkthrough, then closed when the challenge starts', async () => {
    const user = userEvent.setup()
    renderLessonPage('git-remote')
    expect(screen.queryByRole('button', { name: 'Show commands' })).not.toBeInTheDocument()

    const input = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git remote{Enter}')
    await user.type(input, addOrigin)
    await user.type(input, 'git remote{Enter}')
    expect(screen.queryByRole('button', { name: 'Show commands' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /start challenge/i }))
    expect(screen.getByRole('button', { name: 'Show commands' })).toBeInTheDocument()
    expect(screen.getByText(addSyntax)).not.toBeVisible()
  })

  it('opens on the direct challenge route without disturbing the terminal, and goes away on completion', async () => {
    const user = userEvent.setup()
    renderLessonChallengePage('git-remote')

    const input = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git nope{Enter}')
    await user.click(screen.getByRole('button', { name: 'Show commands' }))

    expect(screen.getByText(addSyntax)).toBeVisible()
    expect(screen.getByText('git add .')).toBeVisible()
    expect(screen.queryByText('git clone')).not.toBeInTheDocument()
    expect(screen.getByText('git nope')).toBeInTheDocument()

    await user.type(input, addOrigin)
    expect(screen.getByRole('heading', { name: /lesson complete/i })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /commands/i })).not.toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run them to verify they fail**

Run: `pnpm exec vitest run src/routes/LessonPage.test.tsx`
Expected: the two new tests FAIL, unable to find a "Show commands" button; the rest PASS.

- [ ] **Step 3: Integrate into `LessonPage`**

In `src/routes/LessonPage.tsx`, add this import after the `CommandLine` import:

```tsx
import CommandReference from '../components/CommandReference/CommandReference'
```

Change the `LESSONS` import to:

```tsx
import { getCommandReference, LESSONS } from '../lesson-content'
```

Replace the challenge block with:

```tsx
      {phase === 'challenge' && lesson.challenge && (
        <div>
          <h2>Your Challenge</h2>
          <p>
            <InlineMarkup text={lesson.challenge.promptText} />
          </p>
          <CommandReference {...getCommandReference(lesson.id)} />
        </div>
      )}
```

- [ ] **Step 4: Run every automated check**

Run each; all must succeed:

```bash
pnpm test
pnpm run lint
pnpm run build
```

- [ ] **Step 5: Verify in a real browser**

Use the project's `verify` skill (`pnpm dev`, then a browser). Its `/world/...` URLs are outdated; use these:

1. Open `/learn/git-cherry-pick/challenge`, the longest list. The reference is closed.
2. Click "Show commands". "This lesson" lists `git cherry-pick <commit>`; "Earlier lessons" starts with `git init`. The lesson panel scrolls, the page does not, and no text overflows sideways.
3. With the list open, type `git status` in the terminal. It runs and the list stays open.
4. Drag the lesson panel to its narrowest. Long syntax wraps.
5. Switch between light and dark themes. Text stays readable in both.
6. At 375x812, open the list in the Lesson tab, switch to Workspace and back. It is still open.
7. Open `/learn/gitignore/challenge`. Only "Earlier lessons" appears.

Fix anything that fails before continuing. Delete any `.playwright-mcp/` folder or screenshots you created.

- [ ] **Step 6: Update `CLAUDE.md`**

Delete the `- **#37** ...` bullet from "Current known gaps". Add this paragraph directly above the `## Current known gaps` heading:

```markdown
**Issue #37 (on-demand command reference) is also closed.** `ConceptLesson` gained a required `commandReference: CommandReferenceEntry[]` (`{ syntax, summary }`; empty when a lesson teaches no new command, as in `gitignore`). `getCommandReference(lessonId)` (`src/lesson-content/commandReference.ts`) walks `UNITS` in order and returns `{ current, earlier }`, deduplicated by `syntax`. `src/components/CommandReference/` renders both groups behind a "Show commands" toggle, mounted by `LessonPage` only in the `'challenge'` phase. It is reference only: no gating and no click-to-type. `commandReferenceContent.test.ts` checks that every listed syntax parses. Design spec: `docs/superpowers/specs/2026-12-22-command-reference-panel-design.md`; plan: `docs/superpowers/plans/2026-12-22-command-reference-panel.md`.
```

- [ ] **Step 7: Commit**

`Closes #37` takes effect only once this reaches `main`.

```bash
git add src/routes/LessonPage.tsx src/routes/LessonPage.test.tsx CLAUDE.md
git commit -m "feat: show command reference during challenges" -m "Closes #37"
```
