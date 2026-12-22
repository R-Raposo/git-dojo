import type { CommandReferenceEntry } from './types'
import { UNITS } from './units'
import type { Unit } from './units'

/** Id of the section holding a lesson's own commands; other ids are unit ids. */
export const THIS_LESSON_SECTION = 'this-lesson'

export interface CommandReferenceGroup {
  id: string
  heading: string
  entries: CommandReferenceEntry[]
}

function groupByUnit(units: Unit[], exclude: CommandReferenceEntry[] = []) {
  const seen = new Set(exclude.map((entry) => entry.syntax))
  const groups: CommandReferenceGroup[] = []
  for (const unit of units) {
    const entries: CommandReferenceEntry[] = []
    for (const entry of unit.lessons.flatMap(
      (lesson) => lesson.commandReference,
    )) {
      if (seen.has(entry.syntax)) continue
      seen.add(entry.syntax)
      entries.push(entry)
    }
    if (entries.length > 0) {
      groups.push({ id: unit.id, heading: unit.title, entries })
    }
  }
  return groups
}

/**
 * Commands to offer as reference in a lesson: its own, then those taught by
 * every lesson before it, by unit. "Before" means registry order, not the
 * player's progress.
 */
export function getCommandReference(
  lessonId: string,
  units: Unit[] = UNITS,
): CommandReferenceGroup[] {
  const unitIndex = units.findIndex((unit) =>
    unit.lessons.some((lesson) => lesson.id === lessonId),
  )
  if (unitIndex === -1) return []

  const unit = units[unitIndex]
  const lessonIndex = unit.lessons.findIndex((lesson) => lesson.id === lessonId)
  const current = unit.lessons[lessonIndex].commandReference
  const earlier = groupByUnit(
    [
      ...units.slice(0, unitIndex),
      { ...unit, lessons: unit.lessons.slice(0, lessonIndex) },
    ],
    current,
  )
  if (current.length === 0) return earlier
  return [
    { id: THIS_LESSON_SECTION, heading: 'This lesson', entries: current },
    ...earlier,
  ]
}

/** Every command in the game, grouped under the unit that first teaches it. */
export function getCommandReferenceByUnit(
  units: Unit[] = UNITS,
): CommandReferenceGroup[] {
  return groupByUnit(units)
}
