import { describe, expect, it } from 'vitest'
import { MAX_SCALE, MIN_SCALE, clampPan, zoomIn, zoomOut } from './zoomPan'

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
