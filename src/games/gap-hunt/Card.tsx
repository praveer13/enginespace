import { Readout } from '@/design/components/Readout'

/*
 * Trace attribution's model card, as the title block's "What this model leaves out" opens it and /about prints it (A§5.9, D-012): what the
 * model keeps, what it leaves out and what it was checked against. The full card is content/cards/trace-room-trace.md, which names
 * packages/sim/trace. The band's figures are the level design's (GAMES.md §6, "Band"), so each says estimated.
 */
export function WorldCard() {
  return (
    <div className="flex flex-col gap-3" data-hunt-card="">
      <p>
        <strong>Keeps.</strong> A trace as its profiler stores it: spans on a CPU lane, a lane of CUDA calls and one or two GPU streams, in whole ns, with a correlation id that
        ties each launch call to the work it queued. A step runs from one step mark to the next, and every ns of it is in exactly one category: a kernel runs, a copy runs and
        no kernel, the GPU is idle while the main thread is busy, or both are idle. A gap ends when the GPU's queue gets work again, and its cause is the main-thread span that
        covers most of the time from the gap's start to the launch that ended it, or a call that waited for the GPU.
      </p>
      <dl className="grid max-w-md grid-cols-[1fr_auto] gap-x-4 gap-y-1">
        <dt>A graded step's largest gap, against the second largest, at least</dt>
        <dd>
          <Readout value={1.5} digits={1} unit="x" tag="estimated" size="sm" />
        </dd>
        <dt>Of the gap's lead-in, one main-thread span covers at least</dt>
        <dd>
          <Readout value={60} unit="%" tag="estimated" size="sm" />
        </dd>
        <dt>Marks a graded step needs, at most</dt>
        <dd>
          <Readout value={12} tag="estimated" size="sm" />
        </dd>
      </dl>
      <p>The three are the level&apos;s design, so that one step has one clear answer. Real steps are not chosen that way.</p>
      <p>
        <strong>Leaves out.</strong> Everything a real profiler adds: other threads than the engine&apos;s main thread, NVTX ranges, Python frames below the engine&apos;s own,
        hardware counters, and the cost of profiling itself. Kernel names are generic and claim nothing about any engine&apos;s kernels. Every trace is made by the course&apos;s
        model of the step loop, with seeded jitter, and no trace captured from vLLM is recorded yet.
      </p>
      <p>
        <strong>Checked against.</strong> The model&apos;s own ground truth: a synthetic trace&apos;s partition is exact, to the ns, because the model made the trace. Nothing
        captured from a real engine yet.
      </p>
    </div>
  )
}
