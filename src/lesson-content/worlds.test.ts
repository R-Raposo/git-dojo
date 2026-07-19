import { describe, expect, it } from 'vitest'
import { createEmptyRepo } from '../git-engine'
import type { ConceptLesson } from './types'
import { deriveLessons, LESSONS, WORLDS } from './worlds'

function makeLesson(id: string, worldId: string): ConceptLesson {
  return {
    id,
    worldId,
    title: id,
    commandName: 'init',
    explainer: { explainerText: 'Explainer.', metaphorText: 'Metaphor.' },
    walkthroughStartingState: createEmptyRepo(),
    walkthrough: [{ narration: 'Run init.', accepted: [{ type: 'init' }] }],
  }
}

describe('WORLDS', () => {
  it('lists the three MVP worlds in design-spec order', () => {
    expect(WORLDS.map((world) => world.id)).toEqual([
      'world-1',
      'world-2',
      'world-3',
    ])
    expect(WORLDS.map((world) => world.title)).toEqual([
      'Saving Your Work',
      'Branching Out',
      'Working With Others',
    ])
  })

  it('has a non-empty tagline for every world', () => {
    for (const world of WORLDS) {
      expect(world.tagline.length).toBeGreaterThan(0)
    }
  })

  it("lists gitInitLesson as world-1's first lesson", () => {
    expect(WORLDS[0].lessons[0]?.id).toBe('git-init')
  })
})

describe('LESSONS', () => {
  it('contains every lesson listed in WORLDS, keyed by lesson id', () => {
    for (const world of WORLDS) {
      for (const lesson of world.lessons) {
        expect(LESSONS[lesson.id]).toBe(lesson)
      }
    }
  })
})

describe('deriveLessons', () => {
  it("throws when a lesson is listed under a world that doesn't match its worldId", () => {
    const worlds = [
      {
        id: 'world-2',
        title: 'Wrong World',
        tagline: 'tagline',
        lessons: [makeLesson('misfiled-lesson', 'world-1')],
      },
    ]
    expect(() => deriveLessons(worlds)).toThrow(/misfiled-lesson/)
  })

  it('throws when two lessons share an id', () => {
    const worlds = [
      {
        id: 'world-1',
        title: 'World One',
        tagline: 'tagline',
        lessons: [makeLesson('dup', 'world-1'), makeLesson('dup', 'world-1')],
      },
    ]
    expect(() => deriveLessons(worlds)).toThrow(/dup/)
  })
})
