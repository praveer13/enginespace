import type { HuntAction } from '@es/play/gap-hunt/types'
import type { HuntView } from '@es/play/gap-hunt/view'
import type { Annotations, Mark } from '@/trace/marks'

/*
 * The bridge between Trace attribution's session and the trace's two drawings (GAMES.md §6, "Controls"; TR3's design, item 9). The session owns
 * the marks and the cause, as its actions; the lanes (src/trace/TraceView.tsx) and the list (src/trace/ListMode.tsx) draw what it holds and
 * say what the learner asked for. This file turns the session's marks into what the two draw, and what they ask for into the session's
 * actions, or into the reason the session would refuse them, before anything is dispatched: a pick is applied whole or not at all.
 *
 * The lanes' own reducer keeps the view (the window, the cursor, the mark being made) and is never the record. A mark the lanes have finished
 * but not yet tagged is not the session's, since a session mark has a category; the bridge keeps it as "waiting" and draws it, until a key or a
 * plate gives it one. Pure, so the tests walk it under Bun.
 */

/** A stretch the lanes marked and have not tagged yet. */
export interface Waiting {
  readonly fromNs: number
  readonly toNs: number
}

/** What the session holds of a case's marks, as the bridge reads it. */
export type Held = Pick<HuntView, 'phase' | 'marks' | 'cause' | 'edges' | 'level'>

/** Whether a span may be named as the cause: a frame or a call of the main thread that runs in the step (the session's own rule). */
export type CauseRule = (span: number) => boolean

/** The marks the drawings show: the session's, numbered from 1 in its order, then the stretches waiting for a category. */
export function notesOf(held: Held, waiting: readonly Waiting[] = []): Annotations {
  const marks: Mark[] = held.marks.map((mark, at) => ({ id: at + 1, fromNs: mark.fromNs, toNs: mark.toNs, category: mark.category, label: '' }))
  for (const stretch of waiting) marks.push({ id: marks.length + 1, fromNs: stretch.fromNs, toNs: stretch.toNs, category: null, label: '' })
  return { marks, cause: held.cause, nextId: marks.length + 1 }
}

/** The outcome of a request: the actions to dispatch, in order, and what waits; or the reason it is refused, in the learner's words. */
export type Bridged = { readonly ok: true; readonly actions: readonly HuntAction[]; readonly waiting: readonly Waiting[] } | { readonly ok: false; readonly why: string }

/** Why the session would refuse, in words a learner can act on. */
export const WHY = {
  guessFirst: 'Commit your guess first: it is in the dock.',
  edges: 'A mark runs from one edge of an event inside the step to another edge inside it.',
  locked: 'The marks that came with the step stay as they are: mark the stretches around them.',
  cause: 'The cause is a frame or a call on the main thread, inside this step.',
  over: 'This step is submitted.',
  nothing: 'This level asks for a count, not for marks.',
} as const

const key = (m: { fromNs: number; toNs: number; category: string | null }) => `${m.fromNs}:${m.toNs}:${m.category}`

/** Checks the marks one at a time, as the session will apply them, and returns why the first that cannot apply is refused. */
function check(held: Held, actions: readonly HuntAction[], causeOk: CauseRule): string | null {
  if (actions.length === 0) return null
  if (held.level === 'graphs') return WHY.nothing
  if (held.phase === 'over') return WHY.over
  if (held.phase === 'commit') return WHY.guessFirst
  const edges = new Set(held.edges)
  const locked = held.marks.filter((mark) => mark.locked).length
  let count = held.marks.length
  for (const action of actions) {
    if (action.t === 'unmark') {
      if (action.index < locked) return WHY.locked
      if (action.index >= count) return WHY.edges
      count--
    } else if (action.t === 'mark') {
      if (!(action.from < action.to) || !edges.has(action.from) || !edges.has(action.to)) return WHY.edges
      count++
    } else if (action.t === 'cause') {
      if (action.event !== null && !causeOk(action.event)) return WHY.cause
    }
  }
  return null
}

/**
 * What a change of the lanes' marks asks of the session. Each mark of the session that the lanes no longer hold, with its edges and its
 * category, is taken back; each tagged mark they hold that the session does not is made; a new cause is named. A mark with no category yet
 * waits. The marks the case started with cannot be taken back, and a mark must run between two edges inside the step.
 */
export function fromLanes(held: Held, next: Annotations, causeOk: CauseRule): Bridged {
  const pool = new Map<string, number[]>()
  next.marks.forEach((mark, at) => {
    if (mark.category === null) return
    const list = pool.get(key(mark)) ?? []
    list.push(at)
    pool.set(key(mark), list)
  })
  const gone: number[] = []
  held.marks.forEach((mark, at) => {
    const list = pool.get(key(mark))
    if (list !== undefined && list.length > 0) list.shift()
    else gone.push(at)
  })
  const added = [...pool.values()].flat().sort((a, b) => a - b).map((at) => next.marks[at])
  const actions: HuntAction[] = [
    ...gone.sort((a, b) => b - a).map((index): HuntAction => ({ t: 'unmark', index })),
    ...added.map((mark): HuntAction => ({ t: 'mark', from: mark.fromNs, to: mark.toNs, category: mark.category as NonNullable<Mark['category']> })),
    ...(next.cause === held.cause ? [] : [{ t: 'cause', event: next.cause } satisfies HuntAction]),
  ]
  const why = check(held, actions, causeOk)
  if (why !== null) return { ok: false, why }
  const waiting = next.marks.filter((mark) => mark.category === null).map((mark) => ({ fromNs: mark.fromNs, toNs: mark.toNs }))
  return { ok: true, actions, waiting }
}

/** What the list's actions ask of the session: they are the session's own (src/trace/list.ts), so they pass through once they are checked. */
export function fromList(held: Held, actions: readonly HuntAction[], causeOk: CauseRule): Bridged {
  const why = check(held, actions, causeOk)
  return why === null ? { ok: true, actions, waiting: [] } : { ok: false, why }
}
