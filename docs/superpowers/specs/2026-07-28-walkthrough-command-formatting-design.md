# Walkthrough command formatting (issue #58)

## Problem

The command a player actually needs to type next to advance a walkthrough
step is currently buried inline inside a paragraph of narration prose (e.g.
`"Two new files have shown up... Check the checklist — git status."`),
making it easy to miss exactly what to type. More broadly, *any* git command
mentioned anywhere in lesson prose — explainer text, metaphor text, a
walkthrough's narration, a challenge's prompt text — renders as plain text
today, with no visual distinction from surrounding sentences.

This affects all 15 shipped lessons' authored copy (`src/lesson-content/lessons/*.ts`),
rendered in `src/routes/LessonPage.tsx`.

## Goals

1. The literal command a player needs to type next in a walkthrough step
   renders on its own visually separated, monospace line.
2. Any other git command mentioned in prose anywhere in a lesson
   (explainer, metaphor, narration, challenge prompt/completion text) —
   examples, alternates, past/future commands referenced in passing —
   renders in monospace too, but stays inline with its sentence. This is
   explicitly **not** limited to the one actionable command; every command
   reference in prose gets this treatment.
3. These are two visually distinct treatments: an isolated block for "the
   thing to type right now," inline `<code>` styling for "a command being
   talked about."

## Non-goals

- No change to how commands are *matched* (`validateWalkthroughStep`,
  `advanceWalkthrough`, `ParsedCommand` equality) — this is a display-only
  change layered on top of the existing validation.
- No change to `GoalStateChallenge.target` or goal-state validation.
- `promptText` (the open-ended challenge prompt) does not get an isolated
  "next command" treatment, since a challenge is intentionally open-ended —
  it only gets inline command-reference formatting like other prose fields.

## Schema changes (`src/lesson-content/types.ts`)

`WalkthroughStep` gains a new required field:

```ts
export interface WalkthroughStep {
  narration: string
  /** The literal command text the player should type for this step, e.g. `git add .`. */
  command: string
  accepted: ParsedCommand[]
  allowNoOp?: boolean
}
```

`narration` becomes prose-only — it must no longer end with (or otherwise
contain) the actionable command clause; that text moves into `command`
instead. See "Content rewrite" below for how existing narration strings are
edited.

No other interface changes. `GoalStateChallenge.promptText`,
`walkthroughCompleteText`, and `LessonExplainer.explainerText`/
`metaphorText` keep their existing `string` type — they change *meaning*
only, becoming "markup strings" per the convention below, not new types.

### Markup convention for prose strings

Every prose string in lesson content (`narration`, `explainerText`,
`metaphorText`, `promptText`, `walkthroughCompleteText`) may contain
backtick-delimited command references, Markdown-inline-code style:

```
"git status and `git add .` both have to decide what counts as \"new\"..."
```

Content authors wrap **every** git command mention in backticks — not just
the one the player is being told to type. Example, from
`gitCheckoutLesson`'s existing narration:

```ts
// Before (current, unformatted):
'Now do both at once: create a timeline and step onto it — git checkout -b espresso-experiments (or git switch -c espresso-experiments).'

// After:
narration: 'Now do both at once: create a timeline and step onto it (or use the newer `git switch -c` form).'
command: 'git checkout -b espresso-experiments'
```

Here `git checkout -b espresso-experiments` is the actionable command (its
own field, isolated block), while `git switch -c` is a passing reference
mentioned in prose (backtick-wrapped, stays inline).

Un-backtick-wrapped mentions of git commands in prose are a content bug
under this convention (same category as a typo) — not enforced by a type,
but should be caught in review/self-review of the rewritten content.

## Rendering

### `InlineMarkup` component (new: `src/components/InlineMarkup/InlineMarkup.tsx`)

```ts
function InlineMarkup({ text }: { text: string }): JSX.Element
```

Splits `text` on backtick pairs. Plain segments render as text nodes;
backtick-delimited segments render as `<code className="inline-command">`.
No nested markup, no other Markdown syntax supported — backticks are the
only convention this parses. Malformed input (an unpaired backtick) renders
the rest of the string as plain text rather than throwing.

Used everywhere a lesson prose field is rendered in `LessonPage.tsx`:
`explainerText`, `metaphorText`, walkthrough `narration`, `promptText`,
`walkthroughCompleteText` — replacing the current `{someField}` interpolation
inside each `<p>`.

### `CommandLine` component (new: `src/components/CommandLine/CommandLine.tsx`)

```ts
function CommandLine({ command }: { command: string }): JSX.Element
```

Renders `command` in an isolated, monospace, visually boxed block (padding,
subtle background/border, using existing design tokens) — related to but
distinguishable from `Terminal`'s actual command-history output, so players
don't confuse "the command to type" with "a command that was already run."

### `LessonPage.tsx` changes

- `<p>{lesson.explainer.explainerText}</p>` → `<p><InlineMarkup text={lesson.explainer.explainerText} /></p>`, same pattern for `metaphorText`, `promptText`, `walkthroughCompleteText`.
- The walkthrough step block:
  ```tsx
  <p><InlineMarkup text={lesson.walkthrough[walkthroughStepIndex].narration} /></p>
  <CommandLine command={lesson.walkthrough[walkthroughStepIndex].command} />
  ```

## Content rewrite

All 15 lesson files under `src/lesson-content/lessons/` (excluding
`*.test.ts`) need every `WalkthroughStep` updated:

1. Add the new `command` field with the exact command text (matching one of
   that step's `accepted` entries — see Validation below).
2. Edit `narration` to remove the command clause. Where narration currently
   has prose trailing *after* the command mention (e.g. `gitCloneLesson`'s
   `"Register head office's mailbox — git remote add origin .... Clone needs
   somewhere to clone from."`), reflow that trailing prose to come before
   where the command used to sit, since the command is now always rendered
   last (in its own block, after all narration prose) — e.g.: `"Clone needs
   somewhere to clone from — register head office's mailbox first."`
3. Backtick-wrap any *other* git command mentioned in that narration's
   prose (rare within walkthrough steps, but present — e.g. `gitFetchLesson`'s
   `"(git pull would have done both steps in one command.)"`).

Additionally, sweep `explainerText`, `metaphorText`, `promptText`, and
`walkthroughCompleteText` across all 15 lessons for existing plain-text
command mentions (e.g. `gitignoreLesson`'s explainer: `"git status and
git add . both have to decide..."`) and backtick-wrap them.

This is a content-only rewrite — no wording changes beyond what's needed to
extract the command and reflow trailing clauses; no new lessons, no schema
fields beyond `command`.

## Validation (anti-drift safety net)

Each lesson's existing content-integrity test (`*.test.ts` alongside each
lesson file) gains an assertion, via a new shared test helper (e.g.
`src/lesson-content/testHelpers/assertCommandMatchesAccepted.ts`):

```ts
export function assertCommandMatchesAccepted(step: WalkthroughStep): void
```

Parses `step.command` using the existing `command-parser` (`tokenize` +
`parseCommand`) and asserts the resulting `ParsedCommand` deep-equals one
entry in `step.accepted`. This catches authored-display-string drift from
the actual matcher automatically, rather than relying on manual review.

## Styling

- `.inline-command` (used by `InlineMarkup`) and `CommandLine`'s root both
  set `font-family: var(--font-code)` (existing token, already used by
  `Terminal`/`CommitGraph`) — no new font tokens needed.
- `CommandLine` gets a small dedicated CSS block near the existing
  lesson-page/terminal styles: padding, a subtle background/border
  distinguishing it as "an instruction to type this," visually related to
  but distinct from `Terminal`'s command-echo styling (different
  background/border treatment, not identical) so the two don't get confused
  during a lesson.

## Testing

- Component tests for `InlineMarkup` (plain text, single backtick pair,
  multiple pairs, unpaired backtick fallback) and `CommandLine` (renders
  command in a `<code>`/monospace element).
- Existing `LessonPage` tests continue to pass — assert rendered output
  still contains expected text (now split across `InlineMarkup`/`CommandLine`
  rather than one `<p>`).
- Each lesson's content-integrity test gains the
  `assertCommandMatchesAccepted` check for every walkthrough step.
- No new e2e coverage required beyond what already exists per lesson
  (visual-only change to already-covered flows).
