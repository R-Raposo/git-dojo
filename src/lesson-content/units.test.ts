import { describe, expect, it } from 'vitest'
import { createEmptyRepo } from '../git-engine'
import type { ConceptLesson } from './types'
import { deriveLessons, LESSONS, UNITS } from './units'

function makeLesson(id: string, unitId: string): ConceptLesson {
  return {
    id,
    unitId,
    title: id,
    commandName: 'init',
    explainer: { explainerText: 'Explainer.', metaphorText: 'Metaphor.' },
    commandReference: [],
    walkthroughStartingState: createEmptyRepo(),
    walkthrough: [
      { narration: 'Run init.', command: 'git init', accepted: [{ type: 'init' }] },
    ],
  }
}

describe('UNITS', () => {
  it('lists units in design-spec order', () => {
    expect(UNITS.map((unit) => unit.id)).toEqual([
      'unit-1a',
      'unit-1b',
      'unit-2',
      'unit-3',
      'unit-4',
    ])
    expect(UNITS.map((unit) => unit.title)).toEqual([
      'Saving Your Work',
      'Working with History',
      'Branching Out',
      'Working With Others',
      'Rewriting History',
    ])
  })

  it('has a non-empty tagline for every unit', () => {
    for (const unit of UNITS) {
      expect(unit.tagline.length).toBeGreaterThan(0)
    }
  })

  it("lists gitInitLesson as unit-1a's first lesson", () => {
    expect(UNITS[0].lessons[0]?.id).toBe('git-init')
  })
})

describe('LESSONS', () => {
  it('contains every lesson listed in UNITS, keyed by lesson id', () => {
    for (const unit of UNITS) {
      for (const lesson of unit.lessons) {
        expect(LESSONS[lesson.id]).toBe(lesson)
      }
    }
  })
})

describe('lesson summaries', () => {
  it.each(Object.values(LESSONS))('$id has a summary for the Learn page', (lesson) => {
    expect(lesson.summary?.trim()).toBeTruthy()
  })
})

describe('deriveLessons', () => {
  it("throws when a lesson is listed under a unit that doesn't match its unitId", () => {
    const units = [
      {
        id: 'unit-2',
        title: 'Wrong Unit',
        tagline: 'tagline',
        lessons: [makeLesson('misfiled-lesson', 'unit-1')],
      },
    ]
    expect(() => deriveLessons(units)).toThrow(/misfiled-lesson/)
  })

  it('throws when two lessons share an id', () => {
    const units = [
      {
        id: 'unit-1',
        title: 'Unit One',
        tagline: 'tagline',
        lessons: [makeLesson('dup', 'unit-1'), makeLesson('dup', 'unit-1')],
      },
    ]
    expect(() => deriveLessons(units)).toThrow(/dup/)
  })
})
