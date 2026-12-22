import { describe, expect, it } from 'vitest'
import { createEmptyRepo } from '../git-engine'
import {
  getCommandReference,
  getCommandReferenceByUnit,
  THIS_LESSON_SECTION,
} from './commandReference'
import type { CommandReferenceGroup } from './commandReference'
import type { CommandReferenceEntry, ConceptLesson } from './types'
import type { Unit } from './units'

function entry(
  syntax: string,
  summary = `About ${syntax}`,
): CommandReferenceEntry {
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
      {
        narration: 'Run init.',
        command: 'git init',
        accepted: [{ type: 'init' }],
      },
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
      makeLesson('second', 'u1', [
        entry('git add .'),
        entry('git status', 'First wording'),
      ]),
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

function outline(groups: CommandReferenceGroup[]) {
  return groups.map(({ id, heading, entries }) => [
    id,
    heading,
    entries.map((e) => e.syntax),
  ])
}

describe('getCommandReference', () => {
  it('returns only its own section for the first lesson', () => {
    expect(getCommandReference('first', units)).toEqual([
      {
        id: THIS_LESSON_SECTION,
        heading: 'This lesson',
        entries: [entry('git init')],
      },
    ])
  })

  it('puts this lesson first, then earlier commands by unit, without later ones', () => {
    expect(outline(getCommandReference('fourth', units))).toEqual([
      [THIS_LESSON_SECTION, 'This lesson', ['git log']],
      ['u1', 'One', ['git init', 'git add .', 'git status']],
    ])
  })

  it('includes earlier lessons of the same unit under that unit', () => {
    expect(outline(getCommandReference('fifth', units))).toEqual([
      [THIS_LESSON_SECTION, 'This lesson', ['git diff']],
      ['u1', 'One', ['git init', 'git add .', 'git status']],
      ['u2', 'Two', ['git log']],
    ])
  })

  it('keeps the first occurrence when earlier lessons repeat a command', () => {
    const entries = getCommandReference('fourth', units).flatMap(
      (group) => group.entries,
    )
    expect(entries).toContainEqual(entry('git status', 'First wording'))
    expect(entries).not.toContainEqual(entry('git status', 'Second wording'))
  })

  it("omits a command from its unit when it is one of this lesson's own", () => {
    expect(outline(getCommandReference('third', units))).toEqual([
      [THIS_LESSON_SECTION, 'This lesson', ['git status']],
      ['u1', 'One', ['git init', 'git add .']],
    ])
  })

  it('returns nothing for an unknown lesson id', () => {
    expect(getCommandReference('nope', units)).toEqual([])
  })

  it('defaults to the real registry, without revealing --amend in the commit lesson', () => {
    const syntaxes = getCommandReference('git-commit').flatMap((group) =>
      group.entries.map((e) => e.syntax),
    )
    expect(syntaxes).toContain('git commit -m "<message>"')
    expect(syntaxes).toContain('git add .')
    expect(syntaxes.some((syntax) => syntax.includes('--amend'))).toBe(false)
  })
})

describe('getCommandReferenceByUnit', () => {
  it('groups every command under the unit that first teaches it', () => {
    expect(outline(getCommandReferenceByUnit(units))).toEqual([
      ['u1', 'One', ['git init', 'git add .', 'git status']],
      ['u2', 'Two', ['git log', 'git diff']],
    ])
  })

  it('omits a unit that introduces no commands', () => {
    const empty: Unit = {
      id: 'u3',
      title: 'Three',
      tagline: 'Three.',
      lessons: [],
    }
    expect(
      getCommandReferenceByUnit([...units, empty]).map((g) => g.id),
    ).toEqual(['u1', 'u2'])
  })
})
