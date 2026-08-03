import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import ResizablePanels from './ResizablePanels'

function renderPanels(
  defaultFirstPercent?: number,
  minFirstPercent?: number,
  maxFirstPercent?: number,
) {
  return render(
    <ResizablePanels
      first={<div data-testid="first-content">first</div>}
      second={<div data-testid="second-content">second</div>}
      dividerLabel="Resize first and second columns"
      defaultFirstPercent={defaultFirstPercent}
      minFirstPercent={minFirstPercent}
      maxFirstPercent={maxFirstPercent}
    />,
  )
}

describe('ResizablePanels', () => {
  it('renders both panel contents', () => {
    renderPanels()
    expect(screen.getByTestId('first-content')).toBeInTheDocument()
    expect(screen.getByTestId('second-content')).toBeInTheDocument()
  })

  it('defaults to an even 50/50 split when no default is given', () => {
    renderPanels()
    const columns = screen.getAllByTestId('resizable-panels-column')
    expect(columns[0]).toHaveStyle({ width: '50%' })
    expect(columns[1]).toHaveStyle({ width: '50%' })
  })

  it('starts at a custom default split when given one', () => {
    renderPanels(70)
    const columns = screen.getAllByTestId('resizable-panels-column')
    expect(columns[0]).toHaveStyle({ width: '70%' })
    expect(columns[1]).toHaveStyle({ width: '30%' })
  })

  it('resizes both columns when the divider is dragged', () => {
    const { container } = renderPanels()
    const containerEl = container.querySelector(
      '.resizable-panels',
    ) as HTMLDivElement
    containerEl.getBoundingClientRect = () => ({ width: 1000 }) as DOMRect

    const divider = screen.getByLabelText('Resize first and second columns')
    fireEvent.mouseDown(divider, { clientX: 500 })
    fireEvent.mouseMove(window, { clientX: 600 })
    fireEvent.mouseUp(window)

    const columns = screen.getAllByTestId('resizable-panels-column')
    expect(columns[0]).toHaveStyle({ width: '60%' })
    expect(columns[1]).toHaveStyle({ width: '40%' })
  })

  it('clamps the first column at the minimum width when dragged past it', () => {
    const { container } = renderPanels()
    const containerEl = container.querySelector(
      '.resizable-panels',
    ) as HTMLDivElement
    containerEl.getBoundingClientRect = () => ({ width: 1000 }) as DOMRect

    const divider = screen.getByLabelText('Resize first and second columns')
    fireEvent.mouseDown(divider, { clientX: 500 })
    fireEvent.mouseMove(window, { clientX: -2000 })
    fireEvent.mouseUp(window)

    const columns = screen.getAllByTestId('resizable-panels-column')
    expect(columns[0]).toHaveStyle({ width: '30%' })
    expect(columns[1]).toHaveStyle({ width: '70%' })
  })

  it('clamps the second column at the minimum width when dragged past it', () => {
    const { container } = renderPanels()
    const containerEl = container.querySelector(
      '.resizable-panels',
    ) as HTMLDivElement
    containerEl.getBoundingClientRect = () => ({ width: 1000 }) as DOMRect

    const divider = screen.getByLabelText('Resize first and second columns')
    fireEvent.mouseDown(divider, { clientX: 500 })
    fireEvent.mouseMove(window, { clientX: 2000 })
    fireEvent.mouseUp(window)

    const columns = screen.getAllByTestId('resizable-panels-column')
    expect(columns[0]).toHaveStyle({ width: '70%' })
    expect(columns[1]).toHaveStyle({ width: '30%' })
  })

  it('honors a custom minFirstPercent, overriding the default clamp', () => {
    const { container } = renderPanels(70, 60)
    const containerEl = container.querySelector(
      '.resizable-panels',
    ) as HTMLDivElement
    containerEl.getBoundingClientRect = () => ({ width: 1000 }) as DOMRect

    const divider = screen.getByLabelText('Resize first and second columns')
    fireEvent.mouseDown(divider, { clientX: 500 })
    fireEvent.mouseMove(window, { clientX: -2000 })
    fireEvent.mouseUp(window)

    const columns = screen.getAllByTestId('resizable-panels-column')
    expect(columns[0]).toHaveStyle({ width: '60%' })
    expect(columns[1]).toHaveStyle({ width: '40%' })
  })

  it('honors a custom maxFirstPercent, overriding the default clamp', () => {
    const { container } = renderPanels(50, undefined, 55)
    const containerEl = container.querySelector(
      '.resizable-panels',
    ) as HTMLDivElement
    containerEl.getBoundingClientRect = () => ({ width: 1000 }) as DOMRect

    const divider = screen.getByLabelText('Resize first and second columns')
    fireEvent.mouseDown(divider, { clientX: 500 })
    fireEvent.mouseMove(window, { clientX: 2000 })
    fireEvent.mouseUp(window)

    const columns = screen.getAllByTestId('resizable-panels-column')
    expect(columns[0]).toHaveStyle({ width: '55%' })
    expect(columns[1]).toHaveStyle({ width: '45%' })
  })

  it('disables text selection on the page while dragging, and restores it after', () => {
    const { container } = renderPanels()
    const containerEl = container.querySelector(
      '.resizable-panels',
    ) as HTMLDivElement
    containerEl.getBoundingClientRect = () => ({ width: 1000 }) as DOMRect

    expect(document.body.style.userSelect).toBe('')

    const divider = screen.getByLabelText('Resize first and second columns')
    fireEvent.mouseDown(divider, { clientX: 500 })
    expect(document.body.style.userSelect).toBe('none')

    fireEvent.mouseMove(window, { clientX: 600 })
    expect(document.body.style.userSelect).toBe('none')

    fireEvent.mouseUp(window)
    expect(document.body.style.userSelect).toBe('')
  })

  it('applies a resize cursor to the page while dragging, and restores it after', () => {
    const { container } = renderPanels()
    const containerEl = container.querySelector(
      '.resizable-panels',
    ) as HTMLDivElement
    containerEl.getBoundingClientRect = () => ({ width: 1000 }) as DOMRect

    const divider = screen.getByLabelText('Resize first and second columns')
    fireEvent.mouseDown(divider, { clientX: 500 })
    expect(document.body.style.cursor).toBe('col-resize')

    fireEvent.mouseUp(window)
    expect(document.body.style.cursor).toBe('')
  })

  it('marks the divider as dragging while the mouse is held, and clears it on release', () => {
    const { container } = renderPanels()
    const containerEl = container.querySelector(
      '.resizable-panels',
    ) as HTMLDivElement
    containerEl.getBoundingClientRect = () => ({ width: 1000 }) as DOMRect

    const divider = screen.getByLabelText('Resize first and second columns')
    expect(divider.className).not.toContain('resizable-panels-divider-dragging')

    fireEvent.mouseDown(divider, { clientX: 500 })
    expect(divider.className).toContain('resizable-panels-divider-dragging')

    fireEvent.mouseUp(window)
    expect(divider.className).not.toContain('resizable-panels-divider-dragging')
  })
})

describe('vertical orientation', () => {
  it('sizes columns by height instead of width', () => {
    render(
      <ResizablePanels
        orientation="vertical"
        first={<div data-testid="first-content">first</div>}
        second={<div data-testid="second-content">second</div>}
        dividerLabel="Resize top and bottom rows"
      />,
    )
    const columns = screen.getAllByTestId('resizable-panels-column')
    expect(columns[0]).toHaveStyle({ height: '50%' })
    expect(columns[1]).toHaveStyle({ height: '50%' })
  })

  it('exposes aria-orientation="horizontal" on the divider', () => {
    render(
      <ResizablePanels
        orientation="vertical"
        first={<div>first</div>}
        second={<div>second</div>}
        dividerLabel="Resize top and bottom rows"
      />,
    )
    expect(screen.getByLabelText('Resize top and bottom rows')).toHaveAttribute(
      'aria-orientation',
      'horizontal',
    )
  })

  it('resizes both rows when the divider is dragged vertically', () => {
    const { container } = render(
      <ResizablePanels
        orientation="vertical"
        first={<div>first</div>}
        second={<div>second</div>}
        dividerLabel="Resize top and bottom rows"
      />,
    )
    const containerEl = container.querySelector('.resizable-panels') as HTMLDivElement
    containerEl.getBoundingClientRect = () => ({ height: 1000 }) as DOMRect

    const divider = screen.getByLabelText('Resize top and bottom rows')
    fireEvent.mouseDown(divider, { clientY: 500 })
    fireEvent.mouseMove(window, { clientY: 600 })
    fireEvent.mouseUp(window)

    const columns = screen.getAllByTestId('resizable-panels-column')
    expect(columns[0]).toHaveStyle({ height: '60%' })
    expect(columns[1]).toHaveStyle({ height: '40%' })
  })
})
