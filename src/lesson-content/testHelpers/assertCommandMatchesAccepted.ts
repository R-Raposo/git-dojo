import { expect } from 'vitest'
import { parseCommand } from '../../command-parser'
import type { WalkthroughStep } from '../types'

export function assertCommandMatchesAccepted(step: WalkthroughStep): void {
  const result = parseCommand(step.command)
  expect(result.ok, result.ok ? undefined : result.error).toBe(true)
  if (result.ok) {
    expect(step.accepted).toContainEqual(result.command)
  }
}
