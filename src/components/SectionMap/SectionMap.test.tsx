import { act, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import SectionMap from './SectionMap'

const SECTIONS = [
  { id: 'one', label: 'One', to: '/' },
  { id: 'two', label: 'Two', to: '#two' },
]

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('SectionMap', () => {
  it('links to every section and marks the one on screen', () => {
    let report: (id: string) => void = () => {}
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: IntersectionObserverCallback) {
          report = (id) =>
            act(() =>
              callback(
                [
                  {
                    isIntersecting: true,
                    target: document.getElementById(id)!,
                  } as unknown as IntersectionObserverEntry,
                ],
                this as unknown as IntersectionObserver,
              ),
            )
        }
        observe() {}
        disconnect() {}
      },
    )
    render(
      <MemoryRouter>
        <div id="one" />
        <div id="two" />
        <SectionMap sections={SECTIONS} />
      </MemoryRouter>,
    )
    const one = screen.getByRole('link', { name: 'One' })
    const two = screen.getByRole('link', { name: 'Two' })
    expect(one).toHaveAttribute('aria-current', 'true')
    expect(two).toHaveAttribute('href', '/#two')

    report('two')

    expect(two).toHaveAttribute('aria-current', 'true')
    expect(one).not.toHaveAttribute('aria-current')
  })
})
