---
id: tr3
title: Profile a real engine
status: review
hours: 12                         # [estimated]; docs/PLAN.md §4
hours_by_lane: { B: 5, F: 7 }     # [estimated]
outcomes:
  - Read a trace's tracks, spans, correlation ids and flows, and tie a launch call to the kernel it started
  - Capture a chosen step window with vLLM's torch profiler or nsys, and check a host's driver and perf_event_paranoid before profiling
  - Split a step's wall time into GPU-busy, CPU gap and both idle, and name the cause of each gap off the launch queue
  - Bound a decode step by its bytes and bandwidth, and tell a launch-bound flat curve from a compute-bound one
outcome_kcs:
  - ['tr3.trace-anatomy']
  - ['tr3.capture-window', 'tr3.graph-traces', 'tr3.provider-preflight']
  - ['tr3.partition', 'tr3.gap-cause']
  - ['tr3.step-floor', 'tr3.flat-curve']
artifacts:
  - id: gap-hunt
    lane: B
    title: Attribution of synthetic traces, graded on fresh draws
  - id: tr3.profile
    lane: F
    title: A profile of vLLM on your GPU, with an attribution report and two toggled pairs
worlds: [trace-room-trace]        # the notional-machine cards it uses, as content/cards/<id>.md
prereqs: [ks:T0.L6, ks:T4.L3, tr2]
pins: [vllm, sglang, torch, nsys, perfetto, qwen3-0.6b]
lanes: [B, F]
games: [gap-hunt]
labs: [tr3.profile]
---

A step's wall time is an account, and a profiler trace is the ledger that closes it: read tracks and flows, capture a chosen step window, partition every nanosecond into GPU work, CPU gaps and idle time, and name each gap's cause off the launch queue. Every trace in the browser part is made by the course's model of the step loop and labelled synthetic, and the GPU profiling lab is not published yet.

This module builds on {{ks:T0.L6}} (reading a profile and its wait bars; here you read timelines instead of stacks), {{ks:T5.L10}} (vLLM and SGLang's serving architecture), {{ks:T7.L2}} (cutting warm-up by a rule), {{ks:T4.L3}} (the roofline model) and {{ks:T5.L3}} (prefill vs decode). TR2 is strongly advised, since the module's attribution and lab test TR2's step-loop predictions. TR1 (lessons four to six, the engine's processes) and TR0 (lesson two's syncs and lesson five's NVTX annotation) are advised and not needed: this module gives a stream, a sync and the blocking calls in its own words.

## The browser part

The browser part is six lessons and one game, and none of it needs a GPU.

1. A trace is evidence: tracks, spans, correlation ids and flows.
2. Capturing vLLM at `v0.33.0`: `--profiler-config`, a chosen step window, Perfetto.
3. nsys and CUDA graphs: node-level traces, and what disappears inside a graph.
4. Attribution: every nanosecond in one category, and the cause of a gap.
5. Floors and flat curves: a step cannot beat its bytes.
6. SGLang's profiler and its step labels: the same workload in two engines.

TR3's six lessons are six separate subjects: reading a trace, two capture tools, the partition and gap causes, byte floors and flat curves, and a second engine's profiler. So no lesson carries a table of what changed since the one before.

The game is Trace attribution (`gap-hunt`), on the Traces page: you attribute the gap. Four levels run on synthetic traces made by the course's model of the step loop: `read`, `graphs` and `gap` for practice in the lessons, and `attribute` graded on fresh draws (with `gap` also playable graded on the game's own page). Two further levels wait:

- **Real traces.** Traces captured from vLLM on real GPUs are not recorded yet. Every trace here is made by the course's model of the step loop, and Attribute on its traces counts for this module meanwhile.
- **Your trace.** Opening a trace of your own arrives with the profiling lab, which is not published yet. Until then, every level runs on traces the course's model makes.

Prove: Trace attribution's Attribute level, in Prove mode, on three fresh steps with your coding agent closed. Each lesson ends in a Test on fresh seeds, so recognizing last time's answer earns nothing.

## The part that needs a GPU

The GPU part is a profiling lab that profiles the pinned vLLM on your own GPU with an attribution report and two toggled pairs (CUDA graphs on and off, and async scheduling on and off). It runs on a GPU, outside the browser, and is not published yet, so the Build card below shows what the lab will ask and does not run it. No trace on this site was captured from a real engine, and no number here is a measurement of your hardware.

Credit follows the same line. The module is browser-complete when its lessons' Tests and the graded levels of Trace attribution are credited. It is complete when the lab's receipts are credited as well, and a Prove run with the agent closed is on record.

:::lab
id: tr3.profile
lane: F
stages: [s1, s2, s3, s4, s5]
:::

:::card
kind: notional-machine
id: trace-room-trace
:::
