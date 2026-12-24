export interface Point {
  x: number
  y: number
}

export interface Size {
  width: number
  height: number
}

export interface Position {
  left: number
  top: number
}

/** Space between the anchor and the popover. */
const GAP = 8
/** Minimum space between the popover and the viewport's edges. */
const EDGE = 8

function clamp(start: number, length: number, available: number): number {
  return Math.max(EDGE, Math.min(start, available - EDGE - length))
}

function placeAxis(anchor: number, length: number, available: number): number {
  const after = anchor + GAP
  const before = anchor - GAP - length
  const fitsAfter = after + length <= available - EDGE
  const fitsBefore = before >= EDGE
  return clamp(fitsAfter || !fitsBefore ? after : before, length, available)
}

/** Below and right of the anchor, flipping per axis when that doesn't fit. */
export function placePopover(
  anchor: Point,
  size: Size,
  viewport: Size,
): Position {
  return {
    left: placeAxis(anchor.x, size.width, viewport.width),
    top: placeAxis(anchor.y, size.height, viewport.height),
  }
}

/** Moves a position the minimum distance needed to stay on screen. */
export function clampToViewport(
  position: Position,
  size: Size,
  viewport: Size,
): Position {
  return {
    left: clamp(position.left, size.width, viewport.width),
    top: clamp(position.top, size.height, viewport.height),
  }
}
