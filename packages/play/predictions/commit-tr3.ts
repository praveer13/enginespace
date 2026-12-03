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
  'tr3.l2.p1': {
    says: ['delay_iterations', 'max_iterations', 'how many worker steps'],
    working: [
      '`delay_iterations` skips the first 4 worker steps after `/start_profile` before collection starts, and `max_iterations` caps how many recorded iterations are collected.',
      `With warm-up at 0, every iteration after the delay is recorded until ${figure(6)} iterations have been collected.`,
      `So the capture records ${figure(6)} worker steps.`,
    ],
    sources: [
      { claim: 'vllm.profiling.delay-iterations', text: 'vLLM 4ba787ec (v0.33.0), docs/contributing/profiling.md' },
      { claim: 'vllm.profiling.max-iterations', text: 'vLLM 4ba787ec (v0.33.0), docs/contributing/profiling.md' },
    ],
    tag: 'derived',
    truth: () => 6,
  },
  'tr3.l3.p1': {
    says: ['28 transformer layers', '8 kernels per layer', '--cuda-graph-trace=node'],
    working: [
      'Under `--cuda-graph-trace=node`, Nsight Systems expands a replayed CUDA graph into its individual kernel nodes on the GPU stream.',
      `${figure(28)} layers × ${figure(8)} kernels per layer = ${figure(28 * 8)} kernel spans for one replay.`,
    ],
    sources: [{ claim: 'nsys.graph-trace-node', text: 'Nsight Systems 2026.5 User Guide (archived)' }],
    tag: 'derived',
    truth: () => 28 * 8,
  },
  'tr3.l4.p1': {
    says: ['ends at 40 µs', 'starts at 65 µs', 'host time before the launch call'],
    working: [
      'The first part of a gap between two kernels is the host time from the first kernel\'s end to the start of the second kernel\'s launch call, clipped at zero.',
      `Kernel A ends at ${figure(40)} µs and the launch call starts at ${figure(65)} µs, so ${figure(65)} − ${figure(40)} = ${figure(25)} µs.`,
    ],
    sources: [],
    tag: 'derived',
    truth: () => 25,
  },
  'tr3.l5.p1': {
    says: ['1,191,968,768', '1,008', 'RTX 4090'],
    working: [
      'A batch-one decode step cannot beat the time to read all weight matrices once at datasheet memory bandwidth.',
      `${figure(1191968768)} bytes ÷ (${figure(1008)} × 10^9 bytes/s) = ${figure(1.1825)} ms, or about ${figure(1.18)} ms.`,
    ],
    sources: [
      { claim: 'hw.rtx4090.mem-bw', text: 'NVIDIA Ada GPU Architecture whitepaper, V2.02, Appendix A, Table 2, RTX 4090 column' },
    ],
    tag: 'derived',
    truth: () => 1_191_968_768 / (1_008 * 1e6),
  },
  'tr3.l6.p1': {
    says: ['step[DECODE bs=64', 'how many sequences'],
    working: [
      'In SGLang\'s detailed step label, `bs=64` (and `g_sq=64` for decode) gives the number of sequences decoded in that step.',
      `So this step decoded ${figure(64)} sequences.`,
    ],
    sources: [
      { claim: 'sglang.profiling.step-label-decode', text: 'SGLang 297e54fd (v0.5.23), docs/docs/developer_guide/benchmark_and_profiling.mdx' },
    ],
    tag: 'measured',
    truth: () => 64,
  },
}
