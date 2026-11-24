/*
 * Keeps what the learner is working on in its own box (DC-B): the drawing and the dock each scroll inside their box on a small screen, and a
 * control that focus or the first run's ring lands on is brought whole into that box, by scrolling the box and never the page, so the page
 * does not move under the learner (DC-F). Each box that scrolls, from the control out to the game's frame, is scrolled as little as it takes.
 */

/** Room left between a control and the edge of its box, in px. */
const ROOM = 8

const scrolls = (element: Element): boolean => {
  const style = getComputedStyle(element)
  return /(auto|scroll)/.test(style.overflowY) && element.scrollHeight > element.clientHeight + 1
}

/** Scrolls each box between `element` and the frame so that `element` is whole inside it. */
export function bringIntoBox(element: Element | null): void {
  if (element === null) return
  const frame = element.closest('section[data-game]')
  for (let box = element.parentElement; box !== null && box !== frame; box = box.parentElement) {
    if (!scrolls(box)) continue
    const outer = box.getBoundingClientRect()
    const inner = element.getBoundingClientRect()
    if (inner.height > outer.height - 2 * ROOM) {
      if (inner.top < outer.top || inner.top > outer.bottom - ROOM) box.scrollTop += inner.top - outer.top - ROOM
    } else if (inner.top < outer.top + ROOM) box.scrollTop += inner.top - outer.top - ROOM
    else if (inner.bottom > outer.bottom - ROOM) box.scrollTop += inner.bottom - outer.bottom + ROOM
  }
}

/** Brings whatever takes focus inside `root` whole into its box, once the browser's own scroll for the focus is done. Returns the undo. */
export function keepFocusInBox(root: HTMLElement): () => void {
  let frame = 0
  // A control the pointer pressed is where the hand is already; and the viewer's span table takes focus to the cursor's row as the cursor walks
  // the lanes, which would carry the lanes out of their box. Neither is brought anywhere.
  let pressed = Number.NEGATIVE_INFINITY
  const onPress = () => {
    pressed = performance.now()
  }
  const onFocus = (event: FocusEvent) => {
    const target = event.target
    if (!(target instanceof Element) || target.closest('.es-frame__view, [data-dock-main]') === null) return
    if (performance.now() - pressed < 600 || target.closest('[data-trace-mirror] tbody') !== null) return
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => bringIntoBox(target.closest('label') ?? target))
  }
  root.addEventListener('focusin', onFocus)
  root.addEventListener('pointerdown', onPress, true)
  // A box that changes its size (the dock's first run ending, a phone turned) keeps the control in hand whole in it.
  const resized = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
    const active = document.activeElement
    if (active instanceof Element && root.contains(active) && active.closest('.es-frame__view, [data-dock-main]') !== null) bringIntoBox(active.closest('label') ?? active)
  })
  for (const box of root.querySelectorAll('.es-frame__view, [data-dock-main]')) resized?.observe(box)
  return () => {
    cancelAnimationFrame(frame)
    resized?.disconnect()
    root.removeEventListener('focusin', onFocus)
    root.removeEventListener('pointerdown', onPress, true)
  }
}
