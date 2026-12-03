---
id: tr3.l4
module: tr3
title: "Attribution: every nanosecond in one category, and the cause of a gap"
status: review
minutes: 55
lanes: [B]
kcs: [tr3.partition, tr3.gap-cause]
builds_on: [ks:T0.L6]
---

When a GPU sits idle between two kernels, the timeline tells you why—if you read the launch queue ({{ks:T0.L6}}). A **GPU stream** executes queued work in order, and the CPU feeds that queue with asynchronous launch calls. A **sync** is a blocking call that stalls the CPU until the GPU finishes earlier work: calls such as `cudaStreamSynchronize`, `cudaEventSynchronize`, a blocking device-to-host copy, `.item()` or `.tolist()` drain the launch queue so no new work is ready when the last kernel ends.

Every nanosecond inside one step window belongs to exactly one of four categories: **kernel**, **copy-only**, **CPU gap**, or **both idle**. Start with Trace attribution's `gap` level below to find the largest gap of a synthetic step and name the event on the main thread that caused it.

:::game
id: gap-hunt
level: gap
mode: practice
:::

## The partition of a step

Inside one step window—from one step mark to the next—every nanosecond falls into exactly one category, with no double-counting and no unaccounted remainder:

```text
step time = GPU-busy + CPU gap + both idle
```

**GPU-busy** is the union of all kernel and copy spans across every captured GPU stream, split into **kernel** (any nanosecond with a kernel running on at least one stream) and **copy-only** (a memory copy running while no kernel runs). **CPU gap** is GPU-idle time while the engine's main thread is busy; a CPU gap is the bubble of TR2 as a trace shows it. **Both idle** is GPU-idle time while the main thread is also idle. **Overlap**—main-thread busy time hidden underneath GPU-busy time—is reported beside the partition and sits in none of its three terms.

Because the categories partition the window exactly in integer nanoseconds, every nanosecond of a step's wall time—its time per output token (TPOT)—is accounted for. Real engine captures from the profiling lab are not published yet, so a captured breakdown for your GPU sits as `—` (not measured yet: recorded by the profiling lab on your own GPU) rather than a guessed figure.

## Reading a gap's cause off the launch queue

Finding a GPU-idle stretch is half the job; the other half is naming what caused it. Follow the correlation id backwards from the GPU work that ends the gap:

1. Find the first GPU span that starts at the right edge of the gap, and follow its correlation id back to the CPU launch call that queued it.
2. Look at the lead-in from the gap's start to that launch call on the engine's main thread. The main-thread span covering most of that lead-in is the gap's **cause** (for example, host scheduling, input preparation, or eager launch overhead).
3. If a **blocking call** (`cudaStreamSynchronize`, `cudaEventSynchronize`, a blocking device-to-host copy, `.item()` or `.tolist()`) ends at or after the gap's start, that sync drained the launch queue and caused the stall. A sync costs time only while the GPU still has queued work to finish; once the queue drains, the GPU goes idle until the CPU resumes queueing.

Watch out for wide spans that run *underneath* GPU-busy time: a long CPU span hidden as overlap is not the cause of a gap that opens later.

## The three parts of a gap

Any gap between two kernels splits into up to three non-negative parts, each clipped to the gap itself:

1. **Host time before the launch call:** from the end of the first kernel to the start of the second kernel's launch call (zero if the launch call started before the first kernel ended).
2. **Launch call inside the gap:** the portion of that launch call that falls after the first kernel ended and before the second kernel started (zero if the call returned before the first kernel ended).
3. **Wait after return:** from the launch call's return (or the first kernel's end, whichever is later) to the second kernel's start.

For example, suppose kernel `A` ends at `30 µs`, the launch call for kernel `B` runs from `85 µs` to `89 µs`, and kernel `B` starts at `95 µs` [synthetic]. The `65 µs` gap splits into `55 µs` of host time before the call (`85 − 30`), `4 µs` of the call inside the gap (`89 − 85`), and `6 µs` of wait after return (`95 − 89`) [derived]. Now suppose instead that kernel `A` ends at `40 µs`, the launch call for kernel `B` ran earlier from `32 µs` to `36 µs`, and kernel `B` starts at `52 µs` [synthetic]: both the host-before part and the call-in-gap part are `0 µs`, and all `12 µs` of the gap sit in the wait after return (`52 − 40`) [derived].

:::predict
id: tr3.l4.p1
reveal: at-commit
kcs: [tr3.gap-cause]
prompt: "Kernel `A` ends at 40 µs, the launch call for kernel `B` starts at 65 µs and returns at 70 µs, and kernel `B` starts at 78 µs [synthetic]. How many µs of that gap are host time before the launch call starts?"
answer:
  kind: numeric
  unit: "µs"
  rel_tol: 0
:::

:::card
kind: warning
title: Overlap is not in the sum
body: Overlap is main-thread work hidden under GPU-busy time. Report it beside the partition, never inside `GPU-busy + CPU gap + both idle`, or the sum will exceed the step's wall time.
:::

## Exit check

Partition three fresh synthetic steps in Trace attribution's graded `attribute` level, then answer three fresh questions on categories and gap causes.

:::game
id: gap-hunt
level: attribute
mode: graded
:::

:::item
family: tr3.which-category
level: 1
count: 1
:::

:::item
family: tr3.gap-cause
level: 1
count: 2
:::
