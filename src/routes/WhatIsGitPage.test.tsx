import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import WhatIsGitPage from './WhatIsGitPage'

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('WhatIsGitPage', () => {
  it('renders explanatory copy and starts the demo on the empty-repo frame', () => {
    render(<WhatIsGitPage />)

    expect(
      screen.getByRole('heading', { name: /what is git\?/i }),
    ).toBeInTheDocument()
    expect(screen.getByText(/No commits yet\./i)).toBeInTheDocument()
  })

  it('advances to a later frame after the interval elapses', () => {
    render(<WhatIsGitPage />)

    vi.advanceTimersByTime(2500)

    expect(screen.getByText(/Open the café/i)).toBeInTheDocument()
  })

  it('loops back to the empty frame after cycling through all frames', () => {
    render(<WhatIsGitPage />)

    // 5 frames total; advancing 5 full intervals returns to frame 0.
    vi.advanceTimersByTime(2500 * 5)

    expect(screen.getByText(/No commits yet\./i)).toBeInTheDocument()
  })
})
