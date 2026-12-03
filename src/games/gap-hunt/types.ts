import { CAT_KERNEL, spanCount, spanView } from '@es/sim/trace'
import type { EsTrace } from '@es/sim/trace'
import { caseOf } from '@es/play/gap-hunt/engine'
import { huntLevel } from '@es/play/gap-hunt/session'
import type { HuntAction, HuntAsk, HuntScore } from '@es/play/gap-hunt/types'
import type { HuntView } from '@es/play/gap-hunt/view'
import type { FrameRun, RunOutcome } from '@/games/kit/Frame'

/** What every part of Trace attribution's page gets: the run, with the view it draws and the actions it can take (the frame's `FrameRun`). */
export type HuntRun = FrameRun<HuntAction, HuntView, HuntScore, HuntAsk>

/** A finished run: the grade, the debrief, and the reference's view beside the learner's. */
export type HuntOutcome = RunOutcome<HuntView>

/** How the page is played: practice on the pinned seed, with undo; a graded run draws fresh steps when it starts and has no undo. */
export type HuntMode = 'practice' | 'graded'

/** How the step is drawn: the lanes, or on a phone the list of its stretches. */
export type Drawing = 'lanes' | 'list'

/** The case in play: its trace, the step of the trace it is, and the window. Read from the level and the seed, never from the page. */
export interface CaseInPlay {
  readonly trace: EsTrace
  /** The step of the trace, from 0. */
  readonly step: number
  readonly fromNs: number
  readonly toNs: number
}

export function caseInPlay(run: Pick<HuntRun, 'level' | 'seed' | 'view'>): CaseInPlay {
  const c = caseOf(huntLevel(run.level, run.seed), run.view.at)
  return { trace: c.hunt.trace, step: c.hunt.step, fromNs: c.fromNs, toNs: c.toNs }
}

/** A span of the trace, as a picker lists it. */
export interface SpanRow {
  readonly span: number
  readonly name: string
  readonly startNs: number
  readonly durNs: number
  readonly corr: number
}

/** The spans of a kind that run in the window, in time order: the launch calls of the main thread, or the kernels of the GPU. */
export function spansIn(c: CaseInPlay, kind: 'launch' | 'kernel'): SpanRow[] {
  const out: SpanRow[] = []
  for (let i = 0; i < spanCount(c.trace); i++) {
    const v = spanView(c.trace, i)
    if (v.durNs <= 0 || v.endNs <= c.fromNs || v.startNs >= c.toNs) continue
    const wanted = kind === 'launch' ? v.kind === 'cuda-api' && v.cat === 'launch' : v.kind === 'gpu-stream' && v.cat === CAT_KERNEL && v.startNs >= c.fromNs && v.endNs <= c.toNs
    if (wanted) out.push({ span: i, name: v.name, startNs: v.startNs, durNs: v.durNs, corr: v.corr })
  }
  return out.sort((a, b) => a.startNs - b.startNs || a.span - b.span)
}

/** The session's rule for a cause: a frame or a call of the main thread that runs in the step. */
export const causeRuleOf =
  (c: CaseInPlay) =>
  (span: number): boolean => {
    if (!Number.isInteger(span) || span < 0 || span >= spanCount(c.trace)) return false
    const v = spanView(c.trace, span)
    return (v.kind === 'cpu-thread' || v.kind === 'cuda-api') && v.startNs < c.toNs && v.endNs > c.fromNs
  }

/** A span's name, for a line that names the cause. */
export const spanNameOf = (c: CaseInPlay, span: number): string => spanView(c.trace, span).name
