import { spanView } from '@es/sim/trace'
import { CAT_KERNEL } from '@es/sim/trace'
import { copyOf } from '@es/play/gap-hunt/copy'
import { caseOf } from '@es/play/gap-hunt/engine'
import { ghostActions, huntLevel } from '@es/play/gap-hunt/session'
import type { HuntAction, HuntLevelId } from '@es/play/gap-hunt/types'
import type { HuntView } from '@es/play/gap-hunt/view'
import { GAP_WORD } from '@/copy/terms'
import type { GameKit, KitMoment, KitPart } from '@/games/kit/first-move'

/*
 * What Trace attribution gives the instrument frame (REDESIGN §2.6): the parts a level draws, with where each is drawn, its named moments and
 * its first run. The trace is a canvas, which has no part to point at, so every part's callout sits on the DOM beside it: a lane's name in the
 * lanes' gutter, the span table's caption, or on a phone the list's own columns and caption (GAMES.md §6; the games map's point 2).
 */

/** Where a part is drawn: the lanes' gutter at a desk, and the list's columns on a phone. The first that is on the page takes the callout. */
const ANCHORS = {
  cpu: '[data-trace-tape] .es-trace__lane[data-kind="cpu-thread"], [data-trace-list] [data-stretch="0"] [data-side="cpu"]',
  calls: '[data-trace-tape] .es-trace__lane[data-kind="cuda-api"], [data-hunt-calls] legend',
  gpu: '[data-trace-tape] .es-trace__lane[data-kind="gpu-stream"], [data-trace-list] [data-stretch="0"] [data-side="gpu"]',
  table: '[data-trace-mirror] caption, [data-trace-list] caption',
  cause: '[data-trace-bar] [data-command="cause"], [data-list-cause] legend, [data-hunt-cause]',
  unaccounted: '.es-frame__readout [data-readout-id="unaccounted"], [data-hunt-unaccounted]',
  marks: '[data-trace-tape] .es-trace__lane[data-kind="rail"], [data-list-tally]',
  gapWord: '.es-frame__legend .es-legend__entry:nth-child(3)',
  switch: '[data-hunt-replay]',
} as const

const part = (id: string, name: string, sentence: string, anchor?: string, code = false): KitPart => ({ id, name, sentence, ...(code ? { code } : {}), ...(anchor === undefined ? {} : { anchor }) })

const LANES: readonly KitPart[] = [
  part('cpu-lane', 'CPU lane', "The engine's main thread: its Python frames, a frame inside a frame drawn on the row under it.", ANCHORS.cpu),
  part('cuda-calls', 'CUDA calls', 'The calls the main thread makes into CUDA: a launch, a copy or a call that waits for the GPU.', ANCHORS.calls),
  part('gpu-lane', 'GPU lane', 'One GPU stream: the kernels and copies it runs, in the order they were queued. A step may use two.', ANCHORS.gpu),
]

/** The parts each level draws, in the order the first run names them: at most five are called out. */
export function partRows(level: HuntLevelId): KitPart[] {
  switch (level) {
    case 'read':
      return [
        ...LANES,
        part('correlation', 'correlation id', 'The number a launch call and the work it queued both carry: follow it from the call to the kernel.', ANCHORS.table),
        part('span-table', 'span table', 'Every span in view, a lane at a time, with its start, its length and its correlation id.', ANCHORS.table),
      ]
    case 'graphs':
      return [
        part('cuda-graph', 'cudaGraphLaunch', "One call that replays a whole captured graph of kernels: the CPU queues them all at once.", ANCHORS.calls, true),
        part('node-level', 'node-level trace', 'A trace taken with the graph traced node by node, so each kernel of the replay is a span of its own.', ANCHORS.switch),
        ...LANES.slice(2),
        part('span-table', 'span table', 'Every span in view, a lane at a time, with its start and its length: count the kernels here.', ANCHORS.table),
      ]
    case 'gap':
      return [
        ...LANES,
        part('gap', 'gap', 'A stretch of the step in which no kernel and no copy runs on any stream: the GPU is idle. You mark it from one edge to the other.', ANCHORS.marks),
        part('cause', 'cause', "The frame or call of the main thread that kept the launch queue empty: the one that covers most of the gap's lead-in.", ANCHORS.cause),
      ]
    case 'attribute':
      return [
        ...LANES,
        part('cpu-gap', GAP_WORD, `The course's word for the bubble as a trace shows it: the GPU is idle while the main thread is busy.`, ANCHORS.gapWord),
        part('unaccounted', 'unaccounted', 'The ns of the step that no mark covers yet. It has to reach 0.', ANCHORS.unaccounted),
        part('cause', 'cause', "The frame or call of the main thread that kept the launch queue empty before the largest gap.", ANCHORS.cause),
      ]
  }
}

const levelParts = (level: string): readonly string[] => partRows(level as HuntLevelId).map((row) => row.id)

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`

/** The moments of a level: each said once, the first time the learner meets it (REDESIGN §2.6). Every figure is read from the trace. */
function momentsOf(levelId: HuntLevelId, seed: number): readonly KitMoment<HuntView>[] {
  const level = huntLevel(levelId, seed)
  const correlation: KitMoment<HuntView> = {
    id: 'correlation',
    line: (before, after) => {
      if (after.cause === null || after.cause === before.cause) return null
      const c = caseOf(level, after.at)
      const call = spanView(c.hunt.trace, after.cause)
      if (call.kind !== 'cuda-api' || call.corr < 0 || call.cat !== 'launch') return null
      let kernels = 0
      for (let i = 0; i < c.hunt.trace.spans.track.length; i++) {
        const v = spanView(c.hunt.trace, i)
        if (v.kind === 'gpu-stream' && v.cat === CAT_KERNEL && v.corr === call.corr && v.durNs > 0) kernels++
      }
      if (kernels === 0) return null
      return `${call.name} carries correlation id ${call.corr}, and so ${kernels === 1 ? 'does the kernel' : `do the ${kernels} kernels`} it queued on the GPU lane: the call returns at once, and the work runs later.`
    },
    anchor: () => ANCHORS.table,
  }
  const queueEmpty: KitMoment<HuntView> = {
    id: 'queue-empty',
    line: (before, after) => {
      const idle = (view: HuntView) => view.marks.filter((mark) => !mark.locked && (mark.category === 'cpu-gap' || mark.category === 'both-idle')).length
      return idle(after) > idle(before) ? `The GPU idles only when its queue runs empty. In a ${GAP_WORD} the main thread is busy and has not launched the next work; in both idle it waits as well.` : null
    },
    anchor: () => ANCHORS.gpu,
  }
  const overlap: KitMoment<HuntView> = {
    id: 'overlap',
    line: (before, after) => (after.overlap && !before.overlap ? 'Two of your marks of different categories cover the same ns. Every ns of a step belongs to one category: take one of them back.' : null),
    anchor: () => ANCHORS.marks,
  }
  const accounted: KitMoment<HuntView> = {
    id: 'accounted',
    line: (before, after) =>
      after.level === 'attribute' && after.unaccountedNs === 0 && before.unaccountedNs > 0 && !after.overlap
        ? `Every ns of the step is in a category now: kernel, plus copy-only, plus ${GAP_WORD}, plus both idle is the step's time, ${after.window.ns.toLocaleString('en-US')} ns.`
        : null,
    anchor: () => ANCHORS.unaccounted,
  }
  switch (levelId) {
    case 'read':
      return [correlation]
    case 'graphs':
      return []
    case 'gap':
      return [queueEmpty, overlap]
    case 'attribute':
      return [queueEmpty, overlap, accounted]
  }
}

/** The reference's first action in words, as the first run points at it on `read`. */
function moveWords(levelId: HuntLevelId, seed: number, action: HuntAction | null): string {
  if (action === null || action.t !== 'cause' || action.event === null) return ''
  const level = huntLevel(levelId, seed)
  return `Name ${spanView(caseOf(level, 0).hunt.trace, action.event).name} as the launch call`
}

/**
 * What Trace attribution gives the frame. On `read` the first run makes one real move, the reference's first: it names the launch call, and
 * the kernel is left to the learner. Every other level opens on its guess, which the session asks before any mark; the first move there is
 * the answer, so nothing is pointed at.
 */
export function huntKit(levelId: HuntLevelId, seed: number): GameKit<HuntAction, HuntView, never> {
  const level = huntLevel(levelId, seed)
  const words = copyOf(level, GAP_WORD)
  const first = levelId === 'read' ? (ghostActions(level)[0] ?? null) : null
  return {
    parts: partRows(levelId),
    moments: momentsOf(levelId, seed),
    firstMove: first,
    firstMoveWords: moveWords(levelId, seed, first),
    firstMoveKind: levelId === 'read' ? 'the reference run’s first; the kernel it started is yours to find' : undefined,
    firstAsk: levelId === 'read' ? 'none' : 'required',
    askOpen: (view) => view.phase === 'commit',
    isAsk: (action) => action.t === 'commit',
    askWords: () => words.predict?.ask ?? null,
    askLead:
      levelId === 'graphs' ? 'Count the kernels below, with the replay drawn at node level, then commit the count: the level ends on it.' : undefined,
    levelParts,
  }
}

export { plural }
