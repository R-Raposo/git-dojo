import type { CommandReferenceEntry } from './types'
import { UNITS } from './units'
import type { Unit } from './units'

export interface CommandReferenceGroups {
  current: CommandReferenceEntry[]
  earlier: CommandReferenceEntry[]
}

export interface CommandReferenceGroup {
  heading: string
  entries: CommandReferenceEntry[]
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

/** Every command in the game, grouped under the unit that first teaches it. */
export function getCommandReferenceByUnit(
  units: Unit[] = UNITS,
): CommandReferenceGroup[] {
  const seen = new Set<string>()
  return units
    .map((unit) => ({
      heading: unit.title,
      entries: unit.lessons
        .flatMap((lesson) => lesson.commandReference)
        .filter((entry) => {
          if (seen.has(entry.syntax)) return false
          seen.add(entry.syntax)
          return true
        }),
    }))
    .filter((group) => group.entries.length > 0)
}
