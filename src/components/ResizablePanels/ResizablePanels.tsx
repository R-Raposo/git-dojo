import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import './ResizablePanels.css'

interface ResizablePanelsProps {
  first: ReactNode
  second: ReactNode
  dividerLabel: string
  orientation?: 'horizontal' | 'vertical'
  defaultFirstPercent?: number
  minFirstPercent?: number
  maxFirstPercent?: number
}

const MIN_PERCENT = 30
const DEFAULT_FIRST_PERCENT = 50

function ResizablePanels({
  first,
  second,
  dividerLabel,
  orientation = 'horizontal',
  defaultFirstPercent = DEFAULT_FIRST_PERCENT,
  minFirstPercent = MIN_PERCENT,
  maxFirstPercent = 100 - MIN_PERCENT,
}: ResizablePanelsProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [firstPercent, setFirstPercent] = useState(defaultFirstPercent)
  const isVertical = orientation === 'vertical'

  function startDrag(startEvent: React.MouseEvent) {
    const containerEl = containerRef.current
    if (!containerEl) return
    const rect = containerEl.getBoundingClientRect()
    const containerSize = isVertical ? rect.height : rect.width
    const startPos = isVertical ? startEvent.clientY : startEvent.clientX
    const startFirst = firstPercent

    function handleMove(moveEvent: MouseEvent) {
      const pos = isVertical ? moveEvent.clientY : moveEvent.clientX
      const deltaPercent = ((pos - startPos) / containerSize) * 100
      setFirstPercent(
        Math.min(
          maxFirstPercent,
          Math.max(minFirstPercent, startFirst + deltaPercent),
        ),
      )
    }

    function handleUp() {
      window.removeEventListener('mousemove', handleMove)
      window.removeEventListener('mouseup', handleUp)
    }

    window.addEventListener('mousemove', handleMove)
    window.addEventListener('mouseup', handleUp)
  }

  const secondPercent = 100 - firstPercent
  const sizeProperty = isVertical ? 'height' : 'width'

  return (
    <div
      ref={containerRef}
      className={
        isVertical ? 'resizable-panels resizable-panels-vertical' : 'resizable-panels'
      }
    >
      <div
        data-testid="resizable-panels-column"
        className="resizable-panels-column"
        style={{ [sizeProperty]: `${firstPercent}%` }}
      >
        {first}
      </div>
      <div
        className="resizable-panels-divider"
        role="separator"
        aria-orientation={isVertical ? 'horizontal' : 'vertical'}
        aria-label={dividerLabel}
        onMouseDown={startDrag}
      />
      <div
        data-testid="resizable-panels-column"
        className="resizable-panels-column"
        style={{ [sizeProperty]: `${secondPercent}%` }}
      >
        {second}
      </div>
    </div>
  )
}

export default ResizablePanels
