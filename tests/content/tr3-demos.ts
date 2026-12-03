/*
 * The worked numbers of TR3's lessons, computed from the course's trace model (`packages/sim/trace`) and the specimen trace (`src/trace/specimen`),
 * so that every synthetic number a lesson prints is one this file recomputes. `tests/content/tr3-module.test.ts` holds each lesson's text to these
 * functions, and when the model moves a number, the test names the lesson and the figure that went stale.
 */
import { CAT_KERNEL, CAT_LAUNCH, stepWindows, traceBuilder } from '../../packages/sim/trace'
import { specimenTrace } from '../../src/trace/specimen'
import type { ModelTable } from './module-kit'

const NS = 1_000

const fmt = (n: number): string => n.toLocaleString('en-US')
const code = (text: string): string => `\`${text}\``

export interface LaunchRow {
  readonly corr: number
  readonly callStartNs: number
  readonly callDurNs: number
  readonly callEndNs: number
  readonly kernel: string
  readonly kernelStartNs: number
  readonly lagNs: number
}

/** The sixth step (index 5) of `specimenTrace(7)`: the opening step of lesson 1's `trace` block. */
export function l1StepWindow(): { fromNs: number; toNs: number; lengthNs: number } {
  const trace = specimenTrace(7)
  const w = stepWindows(trace)[5]
  if (w === undefined) throw new Error('specimenTrace(7) has no step 5')
  return { fromNs: w.fromNs, toNs: w.toNs, lengthNs: w.toNs - w.fromNs }
}

/** The first `count` launch calls and their matched kernels on step 5 of `specimenTrace(7)`. */
export function l1LaunchRows(count = 4): LaunchRow[] {
  const trace = specimenTrace(7)
  const w = stepWindows(trace)[5]
  if (w === undefined) throw new Error('specimenTrace(7) has no step 5')
  const rows: LaunchRow[] = []
  for (let i = 0; i < trace.spans.startNs.length; i++) {
    const start = trace.spans.startNs[i]
    const dur = trace.spans.durNs[i]
    const end = start + dur
    if (end <= w.fromNs || start >= w.toNs) continue
    if (trace.tracks[trace.spans.track[i]].kind !== 'cuda-api') continue
    if (trace.strings[trace.spans.cat[i]] !== CAT_LAUNCH) continue
    const corr = trace.spans.corr[i]
    let kernelIdx = -1
    for (let j = 0; j < trace.spans.startNs.length; j++) {
      if (trace.tracks[trace.spans.track[j]].kind === 'gpu-stream' && trace.spans.corr[j] === corr) {
        kernelIdx = j
        break
      }
    }
    if (kernelIdx < 0) throw new Error(`no GPU span for correlation id ${corr}`)
    const kernelStart = trace.spans.startNs[kernelIdx]
    rows.push({
      corr,
      callStartNs: start,
      callDurNs: dur,
      callEndNs: end,
      kernel: trace.strings[trace.spans.name[kernelIdx]],
      kernelStartNs: kernelStart,
      lagNs: kernelStart - end,
    })
    if (rows.length === count) break
  }
  return rows
}

/** The model tables that TR3's lessons print, held word for word by `moduleKit`. */
export const MODEL_TABLES: readonly ModelTable[] = [
  {
    lesson: 'tr3.l1',
    header:
      '| Correlation id | Launch call (`CUDA API`) | Call start (ns) [synthetic] | Call end (ns) [synthetic] | Kernel (`GPU stream 0`) | Kernel start (ns) [synthetic] | Wait after return (ns) [synthetic] |',
    rows: () =>
      l1LaunchRows(4).map((row) => [
        code(String(row.corr)),
        code('cudaLaunchKernel'),
        code(fmt(row.callStartNs)),
        code(fmt(row.callEndNs)),
        code(row.kernel),
        code(fmt(row.kernelStartNs)),
        code(fmt(row.lagNs)),
      ]),
  },
]

export interface NumericPrediction {
  readonly kind: 'numeric'
  readonly unit: string
  readonly reference: () => number
}

/** The figure each TR3 prediction's answer is, from its prompt's own timestamps and the trace model. */
export const PREDICTIONS: Readonly<Record<string, NumericPrediction>> = {
  'tr3.l1.p1': {
    kind: 'numeric',
    unit: 'µs',
    reference: () => {
      const b = traceBuilder()
      const api = b.track('cuda-api', 'CUDA API')
      const s1 = b.track('gpu-stream', 'stream 1')
      const s2 = b.track('gpu-stream', 'stream 2')
      const c41 = b.span(api, 10 * NS, 4 * NS, 'cudaLaunchKernel', CAT_LAUNCH, 41)
      const k41 = b.span(s1, 20 * NS, 35 * NS, 'qkv_proj', CAT_KERNEL, 41)
      b.flow(c41, k41, 'launch')
      const c42 = b.span(api, 16 * NS, 4 * NS, 'cudaLaunchKernel', CAT_LAUNCH, 42)
      const k42 = b.span(s2, 24 * NS, 10 * NS, 'rms_norm', CAT_KERNEL, 42)
      b.flow(c42, k42, 'launch')
      const c43 = b.span(api, 22 * NS, 4 * NS, 'cudaLaunchKernel', CAT_LAUNCH, 43)
      const k43 = b.span(s1, 55 * NS, 12 * NS, 'rope', CAT_KERNEL, 43)
      b.flow(c43, k43, 'launch')
      const trace = b.build({ source: 'synthetic', synthetic: true })
      const isLaunch = trace.strings.map((s) => s === CAT_LAUNCH)
      const isKernel = trace.strings.map((s) => s === CAT_KERNEL)
      let callEnd = -1
      let kernelStart = -1
      for (let i = 0; i < trace.spans.startNs.length; i++) {
        if (trace.spans.corr[i] !== 43) continue
        if (isLaunch[trace.spans.cat[i]]) callEnd = trace.spans.startNs[i] + trace.spans.durNs[i]
        if (isKernel[trace.spans.cat[i]]) kernelStart = trace.spans.startNs[i]
      }
      return (kernelStart - callEnd) / NS
    },
  },
  'tr3.l2.p1': {
    kind: 'numeric',
    unit: 'steps',
    reference: () => 6,
  },
  'tr3.l3.p1': {
    kind: 'numeric',
    unit: 'kernels',
    reference: () => 28 * 8,
  },
  'tr3.l4.p1': {
    kind: 'numeric',
    unit: 'µs',
    reference: () => 25,
  },
  'tr3.l5.p1': {
    kind: 'numeric',
    unit: 'ms',
    reference: () => 1_191_968_768 / (1_008 * 1e6),
  },
  'tr3.l6.p1': {
    kind: 'numeric',
    unit: 'sequences',
    reference: () => 64,
  },
}
