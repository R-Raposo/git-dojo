import { describe, expect, it } from 'vitest'
import { WHAT_IS_GIT_DEMO_FRAMES } from './whatIsGitDemoFixtures'

const [firstFrame, ...laterFrames] = WHAT_IS_GIT_DEMO_FRAMES
const repoStates = laterFrames.map((frame) => {
  if (!('repoState' in frame)) throw new Error('expected a commit graph frame')
  return frame.repoState
})

describe('WHAT_IS_GIT_DEMO_FRAMES', () => {
  it('opens on plain files, before git', () => {
    expect(firstFrame).toHaveProperty('files')
  })

  it('then goes from a single commit to a two-parent merge commit', () => {
    expect(repoStates).toHaveLength(4)
    expect(Object.keys(repoStates[0].commits)).toHaveLength(1)

    const last = repoStates[repoStates.length - 1]
    expect(last.commits[last.branches.main].parents).toHaveLength(2)
  })

  it('never loses commits from one frame to the next', () => {
    const counts = repoStates.map((state) => Object.keys(state.commits).length)
    expect(counts).toEqual([...counts].sort((a, b) => a - b))
  })
})
