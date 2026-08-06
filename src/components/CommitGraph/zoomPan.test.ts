import { describe, expect, it } from 'vitest'
import { MAX_SCALE, MIN_SCALE, clampPan, fitScale, zoomIn, zoomOut } from './zoomPan'

describe('zoomIn', () => {
  it('steps scale up by 0.25', () => {
    expect(zoomIn(1)).toBe(1.25)
  })

  it('clamps at MAX_SCALE', () => {
    expect(zoomIn(3)).toBe(3)
    expect(zoomIn(2.9)).toBe(3)
  })
})

describe('zoomOut', () => {
  it('steps scale down by 0.25', () => {
    expect(zoomOut(1.5)).toBe(1.25)
  })

  it('clamps at MIN_SCALE', () => {
    expect(zoomOut(1)).toBe(1)
    expect(zoomOut(1.1)).toBe(1)
  })
})

describe('clampPan', () => {
  it('forces tx/ty to 0 at MIN_SCALE, regardless of input', () => {
    expect(clampPan(50, -50, MIN_SCALE, 400, 300)).toEqual({ tx: 0, ty: 0 })
  })

  it('passes through in-bounds values unchanged', () => {
    // scale=2 on a 400x300 viewBox: content is 800x600,
    // so tx must be in [-400, 0] and ty in [-300, 0].
    expect(clampPan(-100, -50, 2, 400, 300)).toEqual({ tx: -100, ty: -50 })
  })

  it('clamps tx/ty so content can never be dragged fully out of view', () => {
    expect(clampPan(-1000, -1000, 2, 400, 300)).toEqual({ tx: -400, ty: -300 })
    expect(clampPan(1000, 1000, 2, 400, 300)).toEqual({ tx: 0, ty: 0 })
  })

  it('clamps at MAX_SCALE using the same bounds formula', () => {
    // scale=3 on 400x300: content is 1200x900, bounds are [-800,0] / [-600,0]
    expect(clampPan(-5000, -5000, MAX_SCALE, 400, 300)).toEqual({
      tx: -800,
      ty: -600,
    })
  })
})

describe('fitScale', () => {
  it('returns the smaller of the two axis ratios when within the manual zoom range', () => {
    // width ratio: 300/200 = 1.5, height ratio: 140/100 = 1.4 — height is tighter.
    expect(fitScale(200, 100, 300, 140)).toBeCloseTo(1.4)
  })

  it('clamps to MAX_SCALE for content much smaller than the viewport', () => {
    expect(fitScale(10, 10, 300, 300)).toBe(MAX_SCALE)
  })

  it('clamps to MIN_SCALE for content larger than the viewport', () => {
    expect(fitScale(1000, 1000, 300, 300)).toBe(MIN_SCALE)
  })

  it('uses the smaller of the two axis ratios so neither axis overflows', () => {
    // width ratio is generous (3x) but height ratio is exactly 1x — the
    // tighter axis must win so content fits on both axes.
    expect(fitScale(100, 300, 300, 300)).toBe(1)
  })
})
