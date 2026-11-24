/*
 * W2-T20: Trace attribution in the instrument frame (GAMES.md §6; TR3's design, items 5, 9 and 10). Without a browser:
 *
 *   1. The bridge (src/games/gap-hunt/bridge.ts): the session's marks are what the lanes and the list draw, and what they ask for becomes the
 *      session's own actions, checked before anything is dispatched. The marks a case starts with stay; a mark runs between two edges of the
 *      step; a cause is a main-thread span of the step; nothing is marked before the guess. On random requests of the lanes and the list, one
 *      for each seed of the knob (tests/seeds.ts) in chunks of 100, every request the bridge passes applies through the session's reducer without a throw, and the marks it leaves
 *      are the ones asked for; every request it refuses would have thrown or left marks the learner did not ask for.
 *   2. The list's picks of the reference's categories, through the bridge, give the reference's partition and pass a practice case.
 *   3. The frame's five exports: the parts and their anchors on each level, the named moments (each said once, true of the views it is said
 *      of), the first move (on `read` the reference's first, nothing on the others), the dock, the readout and the mirror rendered from views.
 *   4. The graph replay drawn as one launch keeps every span that is not a replay's kernel, and draws each replay as one span from its first
 *      kernel's start to its last kernel's end.
 *   5. No learner-visible line of the page's own words holds "owner", "pinned" as a word, a task id or a level id.
 *   6. The viewer's `sync` command: the host's marks replace the viewer's, and the active mark stays where its edges do.
 */
import { describe, expect, test } from 'bun:test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { below, rngFor } from '@es/sim/core'
import { spanCount, spanView, stepWindows } from '@es/sim/trace'
import type { Category } from '@es/sim/trace'
import { caseOf } from '@es/play/gap-hunt/engine'
import { ghostActions, huntInit, huntLevel, huntReduce } from '@es/play/gap-hunt/session'
import type { HuntAction, HuntLevelId, HuntState } from '@es/play/gap-hunt/types'
import { HUNT_CATEGORY_ORDER } from '@es/play/gap-hunt/types'
import { huntView } from '@es/play/gap-hunt/view'
import type { HuntView } from '@es/play/gap-hunt/view'
import { fromLanes, fromList, notesOf, WHY } from '@/games/gap-hunt/bridge'
import { asOneLaunch, REPLAY_NAME } from '@/games/gap-hunt/graph-view'
import { guardPresses, SAME_SPOT, SAME_TIME, strayPress } from '@/games/gap-hunt/hand'
import { huntKit, partRows } from '@/games/gap-hunt/kit'
import { causeRuleOf, caseInPlay } from '@/games/gap-hunt/types'
import { WAITING_LEVELS } from '@/games/gap-hunt/Game'
import { Controls } from '@/games/gap-hunt/Controls'
import { Mirror } from '@/games/gap-hunt/Mirror'
import { Readout } from '@/games/gap-hunt/Readout'
import type { HuntRun } from '@/games/gap-hunt/types'
import { pickActions, stretchesOf } from '@/trace/list'
import { addMark, NO_ANNOTATIONS } from '@/trace/marks'
import type { Annotations } from '@/trace/marks'
import { buildIndex } from '@/trace/model'
import { initialState, reduce } from '@/trace/state'
import { seeds } from '../seeds'

const LEVELS: readonly HuntLevelId[] = ['read', 'graphs', 'gap', 'attribute']

/** A run as the frame hands it to the slots, for a state: what the dock, the readout and the mirror read. */
function runOf(level: HuntLevelId, seed: number, state: HuntState, overrides: Partial<HuntRun> = {}): HuntRun {
  const view = huntView(state)
  return {
    game: 'gap-hunt',
    level,
    mode: seed === 0 ? 'practice' : 'graded',
    seed,
    view,
    score: { marks: 0, rightNs: 0, scoredNs: 0, unaccountedNs: 0, passed: 0, of: state.level.cases.length },
    ask: null,
    done: state.done,
    turns: state.history.length,
    canUndo: false,
    dispatch: () => undefined,
    undo: () => undefined,
    announce: () => undefined,
    setAutoplay: () => undefined,
    mirrorId: 'mirror',
    restart: () => undefined,
    ledger: false,
    intro: { askShown: true, ring: null },
    guessSkipped: false,
    skipGuess: () => undefined,
    ...overrides,
  }
}

const apply = (state: HuntState, actions: readonly HuntAction[]): HuntState => actions.reduce(huntReduce, state)

/** The state of a level after its guess: the reference's, so the marks start from the case's own. */
function guessed(level: HuntLevelId, seed: number): HuntState {
  const built = huntLevel(level, seed)
  const start = huntInit(built)
  if (level === 'read') return start
  return huntReduce(start, { t: 'commit', prediction: caseOf(built, 0).largest })
}

const key = (marks: readonly { fromNs: number; toNs: number; category: string | null }[]) => marks.map((m) => `${m.fromNs}:${m.toNs}:${m.category}`).sort()

describe('the bridge', () => {
  test('the drawings show the session’s marks, numbered from 1 in its order, then the stretches waiting for a category', () => {
    const state = guessed('gap', 0)
    const view = huntView(state)
    const notes = notesOf(view, [{ fromNs: view.edges[1], toNs: view.edges[2] }])
    expect(notes.marks.length).toBe(view.marks.length + 1)
    expect(notes.marks.map((m) => m.id)).toEqual(notes.marks.map((_, i) => i + 1))
    expect(notes.marks.slice(0, -1).map((m) => m.category)).toEqual(view.marks.map((m) => m.category))
    expect(notes.marks[notes.marks.length - 1].category).toBeNull()
    expect(notes.cause).toBe(view.cause)
  })

  test('nothing is marked before the guess, a mark runs between edges of the step, the marks of the step stay, and a cause is a main-thread span of the step', () => {
    const built = huntLevel('gap', 0)
    const before = huntView(huntInit(built))
    const rule = causeRuleOf(caseInPlay({ level: 'gap', seed: 0, view: before }))
    const one = (view: HuntView, from: number, to: number, category: Category): Annotations => {
      const made = addMark(notesOf(view), from, to, category)
      if (!made.ok) throw new Error(made.why)
      return made.notes
    }
    expect(fromLanes(before, one(before, before.edges[1], before.edges[2], 'cpu-gap'), rule)).toEqual({ ok: false, why: WHY.guessFirst })
    const after = huntView(guessed('gap', 0))
    // An edge outside the step.
    expect(fromLanes(after, one(after, after.window.fromNs - 1_000, after.edges[1], 'cpu-gap'), rule)).toEqual({ ok: false, why: WHY.edges })
    // A mark of the GPU's own work, taken back.
    const less = { ...notesOf(after), marks: notesOf(after).marks.slice(1) }
    expect(fromLanes(after, less, rule)).toEqual({ ok: false, why: WHY.locked })
    // A kernel named as the cause.
    const c = caseOf(built, 0)
    let kernel = -1
    for (let i = 0; i < spanCount(c.hunt.trace) && kernel < 0; i++) if (spanView(c.hunt.trace, i).kind === 'gpu-stream') kernel = i
    expect(fromLanes(after, { ...notesOf(after), cause: kernel }, rule)).toEqual({ ok: false, why: WHY.cause })
    // A mark with no category waits, and asks nothing of the session.
    const waiting = addMark(notesOf(after), after.edges[1], after.edges[2], null)
    if (!waiting.ok) throw new Error(waiting.why)
    expect(fromLanes(after, waiting.notes, rule)).toEqual({ ok: true, actions: [], waiting: [{ fromNs: after.edges[1], toNs: after.edges[2] }] })
    // `graphs` takes no marks.
    const graphs = huntView(huntInit(huntLevel('graphs', 0)))
    expect(fromList(graphs, [{ t: 'cause', event: 0 }], () => true)).toEqual({ ok: false, why: WHY.nothing })
  })

  test('a retag on the lanes takes the mark back and makes it again with its new category', () => {
    const state = guessed('attribute', 0)
    const view = huntView(state)
    const edges = view.edges.filter((ns) => ns > view.window.fromNs)
    const made = addMark(notesOf(view), view.window.fromNs, edges[0], 'cpu-gap')
    if (!made.ok) throw new Error(made.why)
    const rule = causeRuleOf(caseInPlay({ level: 'attribute', seed: 0, view }))
    const first = fromLanes(view, made.notes, rule)
    if (!first.ok) throw new Error(first.why)
    const markedState = apply(state, first.actions)
    const marked = huntView(markedState)
    const retagged = notesOf(marked)
    const last = retagged.marks[retagged.marks.length - 1]
    const next: Annotations = { ...retagged, marks: retagged.marks.map((m) => (m.id === last.id ? { ...m, category: 'both-idle' } : m)) }
    const second = fromLanes(marked, next, rule)
    expect(second.ok).toBe(true)
    if (!second.ok) return
    expect(second.actions).toEqual([
      { t: 'unmark', index: retagged.marks.length - 1 },
      { t: 'mark', from: last.fromNs, to: last.toNs, category: 'both-idle' },
    ])
    expect(key(huntView(apply(markedState, second.actions)).marks)).toEqual(key(next.marks))
  })

  // Random requests of the lanes and the list, in chunks of 100 seeds (DC-H): the bridge passes only what the session takes, and the session
  // then holds exactly the marks the request asked for.
  const SEEDS = seeds(7_000)
  const CHUNK = 100
  const CHUNKS: readonly (readonly number[])[] = Array.from({ length: Math.ceil(SEEDS.length / CHUNK) }, (_, i) => SEEDS.slice(i * CHUNK, (i + 1) * CHUNK))
  test('the chunks of seeds are the seeds, in order, each once', () => expect(CHUNKS.flat()).toEqual(SEEDS))
  for (const chunk of CHUNKS) {
    test(`on ${chunk.length} random requests (seeds ${chunk[0]} to ${chunk[chunk.length - 1]}), what the bridge passes applies, and what it refuses the session would not take as asked`, () => {
      for (const seed of chunk) {
        const rng = rngFor(seed, 'gap-hunt-ui/bridge')
        const level: HuntLevelId = below(rng, 2) === 0 ? 'gap' : 'attribute'
        const state = below(rng, 5) === 0 ? huntInit(huntLevel(level, 0)) : guessed(level, 0)
        const view = huntView(state)
        const rule = causeRuleOf(caseInPlay({ level, seed: 0, view }))
        const c = caseOf(huntLevel(level, 0), 0)
        let notes = notesOf(view)
        // The lanes: a few marks between any two edges of the trace near the step (some outside it), a retag, a removal, a cause.
        const near = [...view.edges, c.fromNs - 500, c.toNs + 500]
        for (let k = below(rng, 4); k > 0; k--) {
          const a = near[below(rng, near.length)]
          const b = near[below(rng, near.length)]
          const made = addMark(notes, a, b, HUNT_CATEGORY_ORDER[below(rng, 4)])
          if (made.ok) notes = made.notes
        }
        if (notes.marks.length > 0 && below(rng, 3) === 0) notes = { ...notes, marks: notes.marks.filter((_, i) => i !== below(rng, notes.marks.length)) }
        if (below(rng, 2) === 0) notes = { ...notes, cause: below(rng, spanCount(c.hunt.trace)) }
        const lanes = fromLanes(view, notes, rule)
        if (lanes.ok) {
          const after = apply(state, lanes.actions)
          expect(key(huntView(after).marks)).toEqual(key(notes.marks.filter((m) => m.category !== null)))
          expect(huntView(after).cause).toBe(notes.cause)
        } else {
          const asked = fromLanesUnchecked(view, notes)
          let threw = false
          try {
            apply(state, asked)
          } catch {
            threw = true
          }
          expect(threw || lanes.why === WHY.locked, `${seed}: ${lanes.why}`).toBe(true)
        }
        // The list: a pick of a random stretch.
        const rows = stretchesOf(c.hunt.trace, { fromNs: c.fromNs, toNs: c.toNs })
        const pick = pickActions(rows, notesOf(view).marks, below(rng, rows.length), HUNT_CATEGORY_ORDER[below(rng, 4)])
        const list = fromList(view, pick, rule)
        if (list.ok) expect(() => apply(state, list.actions)).not.toThrow()
        else expect(list.why === WHY.locked || list.why === WHY.guessFirst).toBe(true)
      }
    })
  }

  test('the list’s picks of the reference’s categories give the reference’s partition and pass a practice case of `attribute` and `gap`', () => {
    for (const level of ['attribute', 'gap'] as const) {
      const built = huntLevel(level, 0)
      const c = caseOf(built, 0)
      let state = guessed(level, 0)
      const rows = stretchesOf(c.hunt.trace, { fromNs: c.fromNs, toNs: c.toNs })
      const gap = c.split.largestGap
      const categoryAt = (ns: number): Category => (c.split.marks.find((m) => m.fromNs <= ns && ns < m.toNs) ?? c.split.marks[0]).category
      rows.forEach((row, i) => {
        if (level === 'gap' && (gap === null || row.fromNs < gap.fromNs || row.toNs > gap.toNs)) return
        const view = huntView(state)
        const asked = pickActions(rows, notesOf(view).marks, i, categoryAt(row.fromNs))
        const bridged = fromList(view, asked, causeRuleOf(caseInPlay({ level, seed: 0, view })))
        if (!bridged.ok) throw new Error(bridged.why)
        state = apply(state, bridged.actions)
      })
      state = apply(state, [{ t: 'cause', event: gap?.cause ?? null }, { t: 'submit' }])
      expect(state.runs[0].result?.passed, level).toBe(true)
    }
  })
})

/** What the lanes ask for, with no check: the session's reducer is the judge of it. */
function fromLanesUnchecked(view: HuntView, next: Annotations): HuntAction[] {
  const edges = [...view.edges, ...next.marks.flatMap((m) => [m.fromNs, m.toNs])]
  const result = fromLanes({ ...view, phase: 'mark', edges, marks: view.marks.map((m) => ({ ...m, locked: false })) }, next, () => true)
  if (!result.ok) throw new Error(`the unchecked diff refused: ${result.why}`)
  return [...result.actions]
}

describe('the frame’s exports', () => {
  test('each level names its parts, at most five called out, each anchored on the DOM beside the canvas, never on the canvas', () => {
    for (const level of LEVELS) {
      const parts = partRows(level)
      expect(parts.length, level).toBeGreaterThan(0)
      expect(new Set(parts.map((p) => p.id)).size).toBe(parts.length)
      for (const part of parts) {
        expect(part.anchor, `${level}/${part.id}`).toBeDefined()
        expect(part.anchor).not.toContain('canvas')
      }
    }
  })

  test('the first run: `read` makes the reference’s first move, naming the launch call; every other level asks its guess first and points at nothing', () => {
    for (const level of LEVELS) {
      const kit = huntKit(level, 0)
      if (level === 'read') {
        expect(kit.firstAsk).toBe('none')
        expect(kit.firstMove).toEqual(ghostActions(huntLevel('read', 0))[0])
        expect(kit.firstMove?.t).toBe('cause')
        expect(kit.firstMoveWords).toMatch(/^Name \S+ as the launch call$/)
      } else {
        expect(kit.firstAsk).toBe('required')
        expect(kit.firstMove).toBeNull()
        expect(kit.firstMoveWords).toBe('')
      }
    }
  })

  test('the named moments are said of what happened: the correlation id is the call’s and its kernels’, and the partition is whole when nothing is unaccounted', () => {
    const read = huntLevel('read', 0)
    const kit = huntKit('read', 0)
    const before = huntView(huntInit(read))
    const after = huntView(apply(huntInit(read), [ghostActions(read)[0]]))
    const line = kit.moments[0].line(before, after)
    expect(line).not.toBeNull()
    const c = caseOf(read, 0)
    const call = spanView(c.hunt.trace, after.cause ?? -1)
    expect(line).toContain(`correlation id ${call.corr}`)
    expect(kit.moments[0].line(after, after)).toBeNull()

    const attr = huntLevel('attribute', 0)
    const akit = huntKit('attribute', 0)
    const reference = ghostActions(attr)
    const start = huntInit(attr)
    const end = apply(start, reference.slice(0, -2))
    const accounted = akit.moments.find((m) => m.id === 'accounted')
    expect(accounted?.line(huntView(apply(start, reference.slice(0, 1))), huntView(end))).toContain(`${huntView(end).window.ns.toLocaleString('en-US')} ns`)
    expect(huntView(end).unaccountedNs).toBe(0)
  })

  test('the dock asks the guess before any mark, then shows the counter, the cause and Submit; the readout holds no answer to the guess', () => {
    const state = huntInit(huntLevel('attribute', 0))
    const dock = renderToStaticMarkup(h(Controls, { run: runOf('attribute', 0, state), drawing: 'lanes', notice: null, onUnmark: () => undefined }))
    expect(dock).toContain('data-hunt-predict')
    expect(dock).not.toContain('data-hunt-submit')
    const held = renderToStaticMarkup(h(Controls, { run: runOf('attribute', 0, state, { intro: { askShown: false, ring: null } }), drawing: 'lanes', notice: null, onUnmark: () => undefined }))
    expect(held).not.toContain('data-hunt-predict')
    const marked = guessed('attribute', 0)
    const after = renderToStaticMarkup(h(Controls, { run: runOf('attribute', 0, marked), drawing: 'list', notice: WHY.locked, onUnmark: () => undefined }))
    expect(after).toContain('data-hunt-submit')
    expect(after).toContain('data-hunt-unaccounted')
    expect(after).toContain('Pick a category for each stretch')
    expect(after).toContain('The marks that came with the step stay')
    const c = caseOf(huntLevel('attribute', 0), 0)
    const readout = renderToStaticMarkup(h(Readout, { view: huntView(state) }))
    const most = c.byCategory[c.largest].toLocaleString('en-US')
    expect(readout).not.toContain(most)
    const mirror = renderToStaticMarkup(h(Mirror, { run: runOf('attribute', 0, marked) }))
    expect(mirror).toContain('came with the step')
  })

  test('the levels that wait say what is missing in plain words, with no build word, task id or level id', () => {
    const text = WAITING_LEVELS.map((level) => `${level.title} ${level.line}`).join(' ')
    expect(text).toContain('Traces captured from vLLM on real GPUs are not recorded yet.')
    expect(text).not.toMatch(/\bowner\b|\bpinned\b|\bW2[ab]?-T\d+|\b(read|graphs|gap|attribute|yours)\b(?!\w)/i)
  })
})

describe('the graph replay as one launch', () => {
  test('keeps every span that is not a replay’s kernel and draws each replay as one span over its kernels', () => {
    const c = caseOf(huntLevel('graphs', 0), 0)
    const node = c.hunt.trace
    const one = asOneLaunch(node)
    const kernels = (t: typeof node) => {
      let n = 0
      for (let i = 0; i < spanCount(t); i++) if (spanView(t, i).cat === 'kernel') n++
      return n
    }
    expect(kernels(one)).toBeLessThan(kernels(node))
    const replays: number[] = []
    for (let i = 0; i < spanCount(one); i++) if (spanView(one, i).name === REPLAY_NAME) replays.push(i)
    expect(replays.length).toBeGreaterThan(0)
    for (const i of replays) {
      const r = spanView(one, i)
      let from = Infinity
      let to = -Infinity
      for (let k = 0; k < spanCount(node); k++) {
        const v = spanView(node, k)
        if (v.kind === 'gpu-stream' && v.cat === 'kernel' && v.corr === r.corr) {
          from = Math.min(from, v.startNs)
          to = Math.max(to, v.endNs)
        }
      }
      expect([r.startNs, r.endNs]).toEqual([from, to])
    }
    expect(stepWindows(one)).toEqual(stepWindows(node))
    expect(one.meta.synthetic).toBe(true)
  })
})

describe('what stays under the hand', () => {
  test('a second press at the same spot within the window, on another control, is a stray; the same control, a key, or a later press is not', () => {
    const at = { x: 100, y: 100, t: 1_000, control: 'BUTTON|||Commit' }
    expect(strayPress(at, { ...at, t: at.t + SAME_TIME - 1, control: 'BUTTON|||Submit' })).toBe(true)
    expect(strayPress(at, { ...at, t: at.t + 300 })).toBe(false)
    expect(strayPress(at, { ...at, t: at.t + SAME_TIME + 1, control: 'BUTTON|||Submit' })).toBe(false)
    expect(strayPress(at, { ...at, x: at.x + SAME_SPOT + 1, t: at.t + 100, control: 'BUTTON|||Submit' })).toBe(false)
    expect(strayPress(null, at)).toBe(false)
    expect(typeof guardPresses).toBe('function')
  })
})

describe('the viewer takes the host’s marks', () => {
  test('`sync` replaces the marks and keeps the active mark where its edges are', () => {
    const c = caseOf(huntLevel('attribute', 0), 0)
    const index = buildIndex(c.hunt.trace)
    const made = addMark(NO_ANNOTATIONS, c.fromNs, c.toNs, 'kernel')
    if (!made.ok) throw new Error(made.why)
    const state = { ...initialState(index, { notes: made.notes }), active: 1 }
    const host: Annotations = { marks: [{ id: 1, fromNs: c.fromNs - 10, toNs: c.fromNs, category: 'copy', label: '' }, { ...made.mark, id: 2 }], cause: null, nextId: 3 }
    const synced = reduce(state, { t: 'sync', notes: host }, index)
    expect(synced.notes).toBe(host)
    expect(synced.active).toBe(2)
    expect(reduce(synced, { t: 'sync', notes: NO_ANNOTATIONS }, index).active).toBeNull()
    expect(reduce(synced, { t: 'sync', notes: host }, index)).toBe(synced)
  })
})
