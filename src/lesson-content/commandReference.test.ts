import { describe, expect, it } from 'vitest'
import { createEmptyRepo } from '../git-engine'
import {
  getCommandReference,
  getCommandReferenceByUnit,
} from './commandReference'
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
    expect(earlier.map((e) => e.syntax)).toEqual([
      'git init',
      'git add .',
      'git status',
    ])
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
    expect(getCommandReference('nope', units)).toEqual({
      current: [],
      earlier: [],
    })
  })

  it('defaults to the real registry, without revealing --amend in the commit lesson', () => {
    const { current, earlier } = getCommandReference('git-commit')
    expect(current.map((e) => e.syntax)).toContain('git commit -m "<message>"')
    expect(earlier.map((e) => e.syntax)).toContain('git add .')
    expect(
      [...current, ...earlier].some((e) => e.syntax.includes('--amend')),
    ).toBe(false)
  })
})

describe('getCommandReferenceByUnit', () => {
  it('groups every command under the unit that first teaches it', () => {
    expect(
      getCommandReferenceByUnit(units).map(({ heading, entries }) => [
        heading,
        entries.map((e) => e.syntax),
      ]),
    ).toEqual([
      ['One', ['git init', 'git add .', 'git status']],
      ['Two', ['git log', 'git diff']],
    ])
  })

  it('omits a unit that introduces no commands', () => {
    const empty: Unit = {
      id: 'u3',
      title: 'Three',
      tagline: 'Three.',
      lessons: [],
    }
    const headings = getCommandReferenceByUnit([...units, empty]).map(
      (g) => g.heading,
    )
    expect(headings).toEqual(['One', 'Two'])
  })
})
