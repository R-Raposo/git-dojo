import { describe, expect, it } from 'vitest'
import { WHAT_IS_GIT_DEMO_FRAMES } from './whatIsGitDemoFixtures'

describe('WHAT_IS_GIT_DEMO_FRAMES', () => {
  it('starts empty and ends on a two-parent merge commit', () => {
    expect(WHAT_IS_GIT_DEMO_FRAMES[0].branches).toEqual({})
    const lastFrame = WHAT_IS_GIT_DEMO_FRAMES[WHAT_IS_GIT_DEMO_FRAMES.length - 1]
    const mainTip = lastFrame.commits[lastFrame.branches.main]
    expect(mainTip.parents).toHaveLength(2)
  })

  it('has 5 frames with strictly non-decreasing commit counts', () => {
    expect(WHAT_IS_GIT_DEMO_FRAMES).toHaveLength(5)
    const counts = WHAT_IS_GIT_DEMO_FRAMES.map(
      (frame) => Object.keys(frame.commits).length,
    )
    for (let i = 1; i < counts.length; i++) {
      expect(counts[i]).toBeGreaterThanOrEqual(counts[i - 1])
    }
  })
})
