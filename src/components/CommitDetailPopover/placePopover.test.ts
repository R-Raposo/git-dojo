import { describe, expect, it } from 'vitest'
import { clampToViewport, placePopover } from './placePopover'

const viewport = { width: 1000, height: 800 }
const size = { width: 300, height: 200 }

describe('placePopover', () => {
  it('prefers below and to the right of the anchor', () => {
    expect(placePopover({ x: 100, y: 100 }, size, viewport)).toEqual({
      left: 108,
      top: 108,
    })
  })

  it('flips left when the right side does not fit', () => {
    expect(placePopover({ x: 900, y: 100 }, size, viewport)).toEqual({
      left: 592,
      top: 108,
    })
  })

  it('flips above when below does not fit', () => {
    expect(placePopover({ x: 100, y: 700 }, size, viewport)).toEqual({
      left: 108,
      top: 492,
    })
  })

  it('stays inside a viewport too small for either side', () => {
    expect(
      placePopover(
        { x: 180, y: 300 },
        { width: 344, height: 400 },
        {
          width: 360,
          height: 640,
        },
      ),
    ).toEqual({ left: 8, top: 232 })
  })
})

describe('clampToViewport', () => {
  it('keeps a position that already fits', () => {
    expect(clampToViewport({ left: 50, top: 60 }, size, viewport)).toEqual({
      left: 50,
      top: 60,
    })
  })

  it('moves only as far as needed when the content grows', () => {
    expect(
      clampToViewport(
        { left: 50, top: 500 },
        { width: 300, height: 400 },
        viewport,
      ),
    ).toEqual({ left: 50, top: 392 })
  })

  it('pins content larger than the viewport to the top-left margin', () => {
    expect(
      clampToViewport(
        { left: 50, top: 50 },
        { width: 2000, height: 2000 },
        viewport,
      ),
    ).toEqual({ left: 8, top: 8 })
  })
})
