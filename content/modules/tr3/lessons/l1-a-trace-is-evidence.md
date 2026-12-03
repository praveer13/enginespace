---
id: tr3.l1
module: tr3
title: "A trace is evidence: tracks, spans, correlation ids and flows"
status: review
minutes: 35
lanes: [B]
kcs: [tr3.trace-anatomy]
builds_on: [ks:T0.L6]
---

A flame graph aggregates stacks across a run ({{ks:T0.L6}}). A profiler trace keeps the clock: it is a timeline of **tracks**, one row per actor. An engine trace pairs three kinds of track: the CPU thread, the **CUDA API** lane where it calls the GPU runtime, and one or more **GPU streams** (each an ordered queue on the device).

Every bar on a track is a **span** with a start time, a duration and a name. To queue GPU work, the CPU makes a **launch call** such as `cudaLaunchKernel`; it returns once queued, and the **kernel** runs on its stream later. Because the CPU queues ahead, time order does not match calls to kernels. Each launch call and its kernel share one **correlation id**, linked by a **flow** arrow.

Open the synthetic trace below, follow a launch call's correlation id to its kernel on the GPU stream, and check your marks.

:::trace
id: tr3-l1-step
seed: 7
tasks: [launch-and-kernel]
:::

## Reading one synthetic step

Every trace in this browser module is synthetic: it comes from the course's step-loop model with seeded jitter, not from a GPU capture. That is useful for learning the grammar because every timestamp and correlation id is exact, and the trace uses the same format (`trace@1`) that the course's exporter writes for real captures: integer nanoseconds from one origin, stored in columns for start, duration, track, name, category and correlation id.

Look at the sixth step of the trace you just opened (`seed: 7`). The step window runs from `39,581,000 ns` to `43,177,000 ns` [synthetic], a length of `3,596,000 ns` (`3.596 ms`) [synthetic]. On the CPU thread, the engine runs `sync`, `schedule`, `prepare` and `launch`. Inside `launch`, the CUDA API lane records one `cudaMemcpyAsync` call (an asynchronous host-to-device memory copy, correlation id `130`), one `cudaLaunchKernel` call per kernel, and a trailing `cudaMemcpyAsync` call (correlation id `155`) for the DtoH copy. On `GPU stream 0`, the copy and kernels run in stream order, starting after the host finishes queueing.

The first four `cudaLaunchKernel` calls of that step and their kernels appear below. Printed by the course's model on 2026-12-02 at `5817055`.

| Correlation id | Launch call (`CUDA API`) | Call start (ns) [synthetic] | Call end (ns) [synthetic] | Kernel (`GPU stream 0`) | Kernel start (ns) [synthetic] | Wait after return (ns) [synthetic] |
|---|---|---|---|---|---|---|
| `131` | `cudaLaunchKernel` | `39,837,615` | `39,873,599` | `rms_norm` | `41,817,853` | `1,944,254` |
| `132` | `cudaLaunchKernel` | `39,920,710` | `39,949,665` | `qkv_proj` | `41,830,661` | `1,880,996` |
| `133` | `cudaLaunchKernel` | `39,955,604` | `39,996,135` | `rope` | `41,882,887` | `1,886,752` |
| `134` | `cudaLaunchKernel` | `40,002,376` | `40,028,203` | `attention` | `41,894,478` | `1,866,275` |

Notice two things in that table. First, the **wait after return** is measured from the launch call's end (`call start + call duration`) to its kernel's start, not from the call's start. For `rms_norm` (correlation id `131`), the call starts at `39,837,615 ns` and lasts `35,984 ns`, so it returns at `39,873,599 ns` [synthetic]. The kernel starts at `41,817,853 ns` [synthetic], which is `1,944,254 ns` after the call returned [derived]. Second, the kernel names (`rms_norm`, `qkv_proj`, `rope`, `attention`) are the course model's generic layer names. What a real vLLM trace holds has not been checked on a captured file yet: the course has opened no trace of the pinned engine, so the span names here are the model's, and the range names cited from vLLM's code are read from source rather than from a capture {{claim:vllm.profiling.trace-event-names}}.

## Why order in time is not enough: two GPU streams

A single stream executes kernels in the order they were queued. Real engines often use more than one GPU stream—for example, a compute stream alongside a communication or copy stream. Each stream is ordered on its own, but two streams run independently.

Suppose the CPU launches three kernels in order:

- Launch `41` (`10 µs` to `14 µs`) queues `qkv_proj` on `stream 1`, which starts at `20 µs` and ends at `55 µs` [synthetic].
- Launch `42` (`16 µs` to `20 µs`) queues `rms_norm` on `stream 2`, which is empty, so `rms_norm` starts at `24 µs` and ends at `34 µs` [synthetic].
- Launch `43` (`22 µs` to `26 µs`) queues `rope` on `stream 1`, which must wait behind `qkv_proj` until `55 µs` [synthetic].

If you pair calls and kernels by start time, you get the wrong kernel whenever a shorter or earlier-ready stream overtakes a busier one. Even on one stream, a long kernel already in flight delays every launch queued behind it, so a kernel's wait after return includes both runtime launch latency and any queueing delay behind earlier work on its own stream. Always follow the correlation id (or its flow arrow), and compute the wait from the call's **return** to the kernel's **start**.

:::predict
id: tr3.l1.p1
reveal: at-commit
kcs: [tr3.trace-anatomy]
prompt: "In the two-stream example above, `launch 43` starts at 22 µs, returns at 26 µs, and queues `rope` on `stream 1` behind `qkv_proj` (which ends at 55 µs) [synthetic]. If `rope` starts at 55 µs [synthetic], how many µs elapse from that launch call's return to `rope`'s start?"
answer:
  kind: numeric
  unit: "µs"
  rel_tol: 0.01
:::

Practice matching a launch call to the kernel it started on a synthetic step in Trace attribution's `read` level below.

:::game
id: gap-hunt
level: read
mode: practice
:::

## How real profilers store the same grammar

When you capture a real PyTorch or vLLM run in the next lesson, the file format is different from `trace@1`, but the grammar is the same. PyTorch's profiler exports traces in Chrome trace event JSON (`export_chrome_trace`) {{claim:torch.profiler.chrome-export}}, and Perfetto opens Chrome JSON files directly in the browser {{claim:perfetto.chrome-json.direct}}.

In Chrome JSON, each event is an object with fields including `pid` (process), `tid` (thread or stream), `ts` (timestamp in microseconds), `ph` (event type), `name`, `cat` (category) and `args` {{claim:perfetto.chrome-json.fields}}. Connecting arrows between a launch call and its kernel are encoded as flow events (`s`, `t` and `f`), which Perfetto renders as arrows between slices {{claim:perfetto.chrome-json.flows}}. Duration slices on one thread must nest cleanly; if two spans overlap without nesting, they are out of spec and Perfetto moves them onto a separate overflow track {{claim:perfetto.chrome-json.nesting}}.

Two markers help you find step boundaries in a real file: PyTorch's profiler labels its own stepped ranges `ProfilerStep#<n>` {{claim:torch.profiler.step-range}}, and vLLM's GPU worker builds a step annotation of the form `execute_context_<n>(<tokens>)_generation_<m>(<tokens>)` around model execution {{claim:vllm.profiling.step-annotation}}. Again, whether a captured trace file of the pinned vLLM puts those exact strings on the expected tracks has not been verified from a capture yet {{claim:vllm.profiling.trace-event-names}}.

## What a trace can and cannot prove

A trace is evidence about the run that produced it, and no more. Turning a profiler on slows inference down significantly, which is why vLLM's own guide warns end users never to enable profiling in production {{claim:vllm.profiling.slows-inference}}. Because overhead, clocks and cache state differ from one capture to the next, a duration in a profile is read inside that profile.

When you compare spans inside one capture, the timeline answers structural questions reliably: which thread was busy, which launch call queued which kernel, how long the kernel waited in its stream's queue, and where the GPU went idle. In the next lesson you learn how to turn vLLM's profiler on for a chosen window of steps without drowning in a multi-gigabyte file.

:::card
kind: warning
title: Read durations inside one capture
body: A duration in a profile is read inside that profile. Turning profiling on adds overhead and slows inference down, so a profiled step's wall time is not an unprofiled benchmark of the engine.
:::

## Exit check

Three fresh questions on tracks, correlation ids and launch-to-kernel waits.

:::item
family: tr3.launch-and-kernel
level: 1
count: 3
:::
