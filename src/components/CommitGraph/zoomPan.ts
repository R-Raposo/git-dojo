export const MIN_SCALE = 1
export const MAX_SCALE = 3
const SCALE_STEP = 0.25

export function zoomIn(scale: number): number {
  return Math.min(MAX_SCALE, scale + SCALE_STEP)
}

export function zoomOut(scale: number): number {
  return Math.max(MIN_SCALE, scale - SCALE_STEP)
}

// Clamps a translate so the content bounding box (width*scale x
// height*scale) can never be dragged fully out of the width x height
// viewport — at rest (scale === MIN_SCALE) this always forces tx/ty to 0.
export function clampPan(
  tx: number,
  ty: number,
  scale: number,
  width: number,
  height: number,
): { tx: number; ty: number } {
  const minTx = Math.min(0, width - width * scale)
  const minTy = Math.min(0, height - height * scale)
  return {
    tx: Math.min(0, Math.max(minTx, tx)),
    ty: Math.min(0, Math.max(minTy, ty)),
  }
}

// Scale that fits `contentWidth`x`contentHeight` inside `width`x`height`
// without overflowing either axis, clamped to the same manual-zoom range
// as zoomIn/zoomOut. `width`/`height` are expected to already include
// CommitGraph's fixed padding, so this ratio is always >= 1 for realistic
// inputs — the MIN_SCALE floor exists for callers that pass in a viewport
// smaller than the content (not exercised by CommitGraph's own geometry
// today, but a real, testable guarantee of this function's contract).
export function fitScale(
  contentWidth: number,
  contentHeight: number,
  width: number,
  height: number,
): number {
  const raw = Math.min(width / contentWidth, height / contentHeight)
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, raw))
}
