import { describe, expect, it } from 'vitest'
import { parseCommand } from '../command-parser'
import { getCommandReference, THIS_LESSON_SECTION } from './commandReference'
import { UNITS } from './units'

const lessons = UNITS.flatMap((unit) => unit.lessons)

describe.each(lessons.map((lesson) => [lesson.id, lesson] as const))(
  'commandReference content: %s',
  (_id, lesson) => {
    it('lists only syntax the game actually supports', () => {
      for (const { syntax } of lesson.commandReference) {
        const result = parseCommand(syntax.replace(/<[^>]+>/g, 'sample'))
        expect(
          result.ok,
          result.ok ? undefined : `${syntax}: ${result.error}`,
        ).toBe(true)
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

describe.each(
  lessons.flatMap((lesson) =>
    lesson.challenge ? [[lesson.id, lesson.challenge] as const] : [],
  ),
)('open reference sections: %s', (id, challenge) => {
  it('opens at least one section, and only sections that exist', () => {
    const available = getCommandReference(id).map((group) => group.id)
    const open = challenge.openReferenceSections ?? [THIS_LESSON_SECTION]
    expect(open.length).toBeGreaterThan(0)
    for (const section of open) expect(available).toContain(section)
  })
})

describe('commandReference content across lessons', () => {
  it('describes a repeated command identically everywhere', () => {
    const summaries = new Map<string, string>()
    for (const { syntax, summary } of lessons.flatMap(
      (lesson) => lesson.commandReference,
    )) {
      expect(summary, syntax).toBe(summaries.get(syntax) ?? summary)
      summaries.set(syntax, summary)
    }
  })
})
