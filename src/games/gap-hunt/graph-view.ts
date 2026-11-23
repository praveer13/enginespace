import { CAT_KERNEL, spanCount, spanView, traceBuilder } from '@es/sim/trace'
import type { EsTrace } from '@es/sim/trace'

/*
 * The `graphs` level's second drawing (GAMES.md §6; TR3's design, item 6): the same replay as a profiler draws it when the graph is not traced
 * node by node. The level's trace is the node-level one, each kernel of the replay a span of its own (`--cuda-graph-trace=node`); here the
 * kernels that one `cudaGraphLaunch` queued, on one stream, are drawn as one span from the first one's start to the last one's end, which is
 * all a trace without the node setting can show of them. Everything else is the trace's own. It is a drawing of the level's trace and
 * holds no number of its own: the count the level asks for is read off the node-level trace.
 */

/** The name the one span of a replay takes. */
export const REPLAY_NAME = 'CUDA graph replay'

/** The trace with each graph replay's kernels on a stream drawn as one span. Returns the trace itself where no launch is a graph's. */
export function asOneLaunch(trace: EsTrace): EsTrace {
  const n = spanCount(trace)
  const graphs = new Set<number>()
  for (let i = 0; i < n; i++) {
    const v = spanView(trace, i)
    if (v.kind === 'cuda-api' && v.name === 'cudaGraphLaunch' && v.corr >= 0) graphs.add(v.corr)
  }
  if (graphs.size === 0) return trace
  const b = traceBuilder()
  const tracks = trace.tracks.map((track) => b.track(track.kind, trace.strings[track.name]))
  const replays = new Map<string, { track: number; from: number; to: number; corr: number }>()
  for (let i = 0; i < n; i++) {
    const v = spanView(trace, i)
    const track = tracks[trace.spans.track[i]]
    if (v.kind === 'gpu-stream' && v.cat === CAT_KERNEL && graphs.has(v.corr)) {
      const key = `${track}/${v.corr}`
      const got = replays.get(key)
      replays.set(key, got === undefined ? { track, from: v.startNs, to: v.endNs, corr: v.corr } : { ...got, from: Math.min(got.from, v.startNs), to: Math.max(got.to, v.endNs) })
      continue
    }
    b.span(track, v.startNs, v.durNs, v.name, v.cat, v.corr)
  }
  for (const replay of replays.values()) b.span(replay.track, replay.from, replay.to - replay.from, REPLAY_NAME, CAT_KERNEL, replay.corr)
  for (const mark of trace.marks) b.mark(mark.tNs, trace.strings[mark.name])
  return b.build(trace.meta)
}
