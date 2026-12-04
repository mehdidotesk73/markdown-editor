import { describe, it, expect } from 'vitest'
import { thumbOf, scrollForThumbAt } from './jumpScroll'

describe('click-to-jump scrollbars', () => {
  // A 400px pane over 2000px of content: the thumb is 400·400/2000 = 80px, with 320px to travel.
  it('sizes and places the thumb like the browser does', () => {
    expect(thumbOf(400, 2000, 0)).toEqual({ len: 80, top: 0 })
    expect(thumbOf(400, 2000, 1600)).toEqual({ len: 80, top: 320 })
    expect(thumbOf(400, 100000, 0).len).toBe(20) // never smaller than the minimum
    expect(thumbOf(400, 300, 0)).toEqual({ len: 400, top: 0 }) // nothing to scroll
  })

  it('jumps so the thumb\'s middle is under the pointer, clamped at the ends', () => {
    expect(scrollForThumbAt(200, 400, 2000)).toBe(800) // middle of the bar → middle of the content
    expect(scrollForThumbAt(40, 400, 2000)).toBe(0) // thumb flush with the top
    expect(scrollForThumbAt(10, 400, 2000)).toBe(0)
    expect(scrollForThumbAt(395, 400, 2000)).toBe(1600) // and the bottom
    expect(scrollForThumbAt(200, 400, 300)).toBe(0)
  })

  it('drags a grabbed thumb from the point it was grabbed', () => {
    // Thumb at the bottom (top 320); grabbed 10px down it, then moved up 100px to y = 230.
    expect(scrollForThumbAt(230, 400, 2000, 10)).toBe(((230 - 10) / 320) * 1600)
    expect(scrollForThumbAt(330, 400, 2000, 10)).toBe(1600) // not moved: stays put
  })
})
