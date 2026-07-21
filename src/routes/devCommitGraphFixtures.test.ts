import { describe, expect, it } from 'vitest'
import { computeGraphLayout } from '../components/CommitGraph/computeGraphLayout'
import { DEV_COMMIT_GRAPH_FIXTURES } from './devCommitGraphFixtures'

describe('DEV_COMMIT_GRAPH_FIXTURES', () => {
  it('has nine fixtures', () => {
    expect(DEV_COMMIT_GRAPH_FIXTURES).toHaveLength(9)
  })

  it('has a unique, non-empty id and title for every fixture', () => {
    const ids = DEV_COMMIT_GRAPH_FIXTURES.map((fixture) => fixture.id)
    const titles = DEV_COMMIT_GRAPH_FIXTURES.map((fixture) => fixture.title)
    expect(new Set(ids).size).toBe(ids.length)
    expect(new Set(titles).size).toBe(titles.length)
    for (const fixture of DEV_COMMIT_GRAPH_FIXTURES) {
      expect(fixture.id.length).toBeGreaterThan(0)
      expect(fixture.title.length).toBeGreaterThan(0)
      expect(fixture.description.length).toBeGreaterThan(0)
    }
  })

  it('has a repoState computeGraphLayout can accept without throwing, for every fixture', () => {
    for (const fixture of DEV_COMMIT_GRAPH_FIXTURES) {
      expect(() => computeGraphLayout(fixture.repoState)).not.toThrow()
    }
  })
})
