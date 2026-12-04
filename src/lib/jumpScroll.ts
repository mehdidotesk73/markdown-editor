// Click-to-jump scrollbars (the .thin-scroll panes). A native scrollbar pages
// one screen per click on its empty part; here a click anywhere on the bar
// jumps the thumb so its middle sits under the pointer, and holding on drags
// it from there. A press on the thumb drags it from the point grabbed. Every
// press on the bar is handled here, so all panes behave alike (a textarea's own
// thumb drag misbehaved in Chromium).

/** Browsers don't shrink a thumb below about this many px. */
export const MIN_THUMB = 20

/** The thumb's length and top along a vertical bar as long as the pane's visible height. */
export function thumbOf(viewport: number, content: number, scrollTop: number, minThumb = MIN_THUMB): { len: number; top: number } {
  if (content <= viewport) return { len: viewport, top: 0 }
  const len = Math.max(minThumb, (viewport * viewport) / content)
  const top = (scrollTop / (content - viewport)) * (viewport - len)
  return { len, top }
}

/**
 * Where to scroll so the thumb sits with the point `grab` px down it at `y`
 * along the bar (clamped to the ends). By default that point is its middle.
 */
export function scrollForThumbAt(y: number, viewport: number, content: number, grab?: number, minThumb = MIN_THUMB): number {
  const max = content - viewport
  if (max <= 0) return 0
  const { len } = thumbOf(viewport, content, 0, minThumb)
  const travel = viewport - len
  if (travel <= 0) return 0
  const fraction = Math.min(1, Math.max(0, (y - (grab ?? len / 2)) / travel))
  return fraction * max
}

/**
 * Make an element's vertical scrollbar jump to a click and follow a drag.
 * Returns a function that removes the listeners.
 */
export function attachJumpScroll(el: HTMLElement): () => void {
  let dragging = false
  /** The press being handled here — its mousedown must be cancelled too. */
  let claimed = false
  const barY = (e: PointerEvent) => e.clientY - el.getBoundingClientRect().top - el.clientTop
  const onBar = (e: PointerEvent) => e.offsetX >= el.clientWidth && el.scrollHeight > el.clientHeight
  /** Where on the thumb it was grabbed: its middle for a press on the empty bar. */
  let grab: number | undefined
  const jump = (e: PointerEvent) => {
    el.scrollTop = scrollForThumbAt(barY(e), el.clientHeight, el.scrollHeight, grab)
  }
  function down(e: PointerEvent) {
    if (e.button !== 0 || !onBar(e)) return
    const { len, top } = thumbOf(el.clientHeight, el.scrollHeight, el.scrollTop)
    const y = barY(e)
    grab = y >= top && y <= top + len ? y - top : undefined // on the thumb: keep that point under the pointer
    e.preventDefault() // no native paging, no text selection
    claimed = true
    dragging = true
    el.setPointerCapture(e.pointerId)
    jump(e)
  }
  function move(e: PointerEvent) {
    if (dragging) jump(e)
  }
  function up(e: PointerEvent) {
    claimed = false
    if (!dragging) return
    dragging = false
    el.releasePointerCapture?.(e.pointerId)
  }
  // The browser's own track paging (repeating while the button is held) comes from
  // mousedown, which cancelling pointerdown doesn't stop: cancel it too.
  function mouseDown(e: MouseEvent) {
    if (!claimed) return
    claimed = false
    e.preventDefault()
  }
  el.addEventListener('pointerdown', down)
  el.addEventListener('mousedown', mouseDown)
  el.addEventListener('pointermove', move)
  el.addEventListener('pointerup', up)
  el.addEventListener('pointercancel', up)
  return () => {
    el.removeEventListener('pointerdown', down)
    el.removeEventListener('mousedown', mouseDown)
    el.removeEventListener('pointermove', move)
    el.removeEventListener('pointerup', up)
    el.removeEventListener('pointercancel', up)
  }
}

/** `v-jump-scroll`: attach on mount, detach on unmount. */
const detach = new WeakMap<HTMLElement, () => void>()
export const vJumpScroll = {
  mounted(el: HTMLElement) {
    detach.set(el, attachJumpScroll(el))
  },
  unmounted(el: HTMLElement) {
    detach.get(el)?.()
    detach.delete(el)
  },
}
