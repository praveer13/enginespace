/**
 * TR3's predictions that are revealed at commit (D-067): each question carries a small trace or arithmetic case of its own, and the answer
 * is computed from the trace model or the module's claims without reading a game run. `tests/play/predictions.test.ts` holds each to the
 * figure that `tests/content/tr3-demos.ts` computes.
 */
import { CAT_KERNEL, CAT_LAUNCH, traceBuilder } from '@es/sim/trace'
import { figure } from './figure'
import type { Commit } from './types'

const NS = 1_000

/** The two-stream example of lesson 1: launch 43 (22–26 µs) queues `rope` on stream 1 behind `qkv_proj` (ends at 55 µs). */
function twoStreamLagUs(): number {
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
}

export const COMMITS: Readonly<Record<string, Commit>> = {
  'tr3.l1.p1': {
    says: ['launch 43', 'returns at 26 µs', 'starts at 55 µs'],
    working: [
      "A kernel's wait after return is measured from the end of its launch call (when the call returns), not from when the call began.",
      `Launch 43 returns at ${figure(26)} µs, and \`rope\` starts on stream 1 at ${figure(55)} µs, once \`qkv_proj\` finishes.`,
      `${figure(55)} − ${figure(26)} = ${figure(twoStreamLagUs())} µs.`,
    ],
    sources: [],
    tag: 'derived',
    truth: () => twoStreamLagUs(),
  },
}
