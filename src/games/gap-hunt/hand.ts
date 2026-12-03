/*
 * What stays under the learner's hand (GAMES.md §2.6; the defect class DC-A). A press that lands where the press before it landed, moments
 * after it, on a control that was not the one pressed then, is a second press meant for the first control: the marks panel, the result or
 * the next step came up under the pointer in between. It is ignored, so a double tap on Commit or Submit never presses what took their
 * place. A key's press has no pointer and is never a stray; a control pressed again (a category picked twice) is still the same control.
 */

/** A press: where, when, and the control it landed on (its tag, name and words; '' for none). */
export interface Press {
  readonly x: number
  readonly y: number
  readonly t: number
  readonly control: string
}

/** How near in space (px) and time (ms) a press must be to the one before it to be that press again [estimated: a double tap is 300 to 600 ms apart]. */
export const SAME_SPOT = 24
export const SAME_TIME = 800

/** Whether a pointer press is a stray: the press before it was at the same spot, just before, on another control. Pure. */
export function strayPress(before: Press | null, now: Press): boolean {
  if (before === null || now.control === '' || now.control === before.control) return false
  return now.t - before.t <= SAME_TIME && Math.hypot(now.x - before.x, now.y - before.y) <= SAME_SPOT
}

/** The control an event landed on, as words that stay the same when it is drawn again: '' where it landed on none. */
function controlOf(target: EventTarget | null): string {
  const element = target instanceof Element ? target.closest('button, a[href], input, select, summary, label, [role="button"]') : null
  if (element === null) return ''
  const input = element.matches('label') ? element.querySelector('input') : null
  return `${element.tagName}|${element.getAttribute('aria-label') ?? ''}|${input?.name ?? ''}|${(element.textContent ?? '').trim()}`
}

/** Ignores stray presses inside `root`. Returns the undo. */
export function guardPresses(root: HTMLElement): () => void {
  let before: Press | null = null
  let now: Press | null = null
  const down = (event: PointerEvent) => {
    before = now
    now = { x: event.clientX, y: event.clientY, t: event.timeStamp, control: controlOf(event.target) }
  }
  const click = (event: MouseEvent) => {
    if (event.detail === 0 || now === null) return
    if (!strayPress(before, { ...now, control: controlOf(event.target) })) return
    event.preventDefault()
    event.stopPropagation()
  }
  root.addEventListener('pointerdown', down, true)
  root.addEventListener('click', click, true)
  return () => {
    root.removeEventListener('pointerdown', down, true)
    root.removeEventListener('click', click, true)
  }
}
