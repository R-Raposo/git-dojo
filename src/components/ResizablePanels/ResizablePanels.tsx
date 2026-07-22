import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import './ResizablePanels.css'

interface ResizablePanelsProps {
  first: ReactNode
  second: ReactNode
  dividerLabel: string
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
  defaultFirstPercent = DEFAULT_FIRST_PERCENT,
  minFirstPercent = MIN_PERCENT,
  maxFirstPercent = 100 - MIN_PERCENT,
}: ResizablePanelsProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [firstPercent, setFirstPercent] = useState(defaultFirstPercent)

  function startDrag(startEvent: React.MouseEvent) {
    const containerEl = containerRef.current
    if (!containerEl) return
    const containerWidth = containerEl.getBoundingClientRect().width
    const startX = startEvent.clientX
    const startFirst = firstPercent

    function handleMove(moveEvent: MouseEvent) {
      const deltaPercent = ((moveEvent.clientX - startX) / containerWidth) * 100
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

  return (
    <div ref={containerRef} className="resizable-panels">
      <div
        data-testid="resizable-panels-column"
        className="resizable-panels-column"
        style={{ width: `${firstPercent}%` }}
      >
        {first}
      </div>
      <div
        className="resizable-panels-divider"
        role="separator"
        aria-orientation="vertical"
        aria-label={dividerLabel}
        onMouseDown={startDrag}
      />
      <div
        data-testid="resizable-panels-column"
        className="resizable-panels-column"
        style={{ width: `${secondPercent}%` }}
      >
        {second}
      </div>
    </div>
  )
}

export default ResizablePanels
