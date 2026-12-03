---
id: tr3.l6
module: tr3
title: "SGLang's profiler and its step labels: the same workload in two engines"
status: review
minutes: 11
lanes: [B]
kcs: [tr3.capture-window, tr3.trace-anatomy]
builds_on: [ks:T5.L10, ks:T5.L3]
---

The trace grammar of this module is engine-independent: tracks, spans, correlation ids, flows and the step partition work identically in vLLM and SGLang ({{ks:T5.L10}}, {{ks:T5.L3}}). What changes between engines is how you arm the profiler and how each engine labels a step on the timeline.

Consider one decode step shown under each engine's step label format:

- **vLLM (`v0.33.0`):** `execute_context_0(0)_generation_64(64)` {{claim:vllm.profiling.step-annotation}}
- **SGLang (`v0.5.23`, detailed annotations on):** `step[DECODE bs=64 g_sq=64 g_sqsq=64 g_sqsk=100032 g_sk=100032]` {{claim:sglang.profiling.step-label-decode}}

:::predict
id: tr3.l6.p1
reveal: at-commit
kcs: [tr3.trace-anatomy]
prompt: "From the SGLang decode label `step[DECODE bs=64 g_sq=64 g_sqsq=64 g_sqsk=100032 g_sk=100032]`, how many sequences did this step decode?"
answer:
  kind: numeric
  unit: "sequences"
  rel_tol: 0
:::

## Arming SGLang's torch profiler

In SGLang `v0.5.23`, `/start_profile` writes traces into the `output_dir` you pass, falling back to `SGLANG_TORCH_PROFILER_DIR` and then `/tmp` if neither is set {{claim:sglang.profiling.dir-default}}. Two fields pick the step window:

- **`start_step` (inclusive):** the step number at which profiling starts, used to skip warm-up iterations {{claim:sglang.profiling.start-step}}.
- **`num_steps`:** how many steps to profile {{claim:sglang.profiling.num-steps}}. With `start_step=3` and `num_steps=10`, SGLang captures steps `3` through `12` (`10` steps total) {{claim:sglang.profiling.step-range}}. Unlike vLLM's HTTP session—which requires `/stop_profile` even after `max_iterations`—when `num_steps` is set, SGLang stops profiling automatically after that many steps, and `/stop_profile` is needed only when `num_steps` is omitted {{claim:sglang.profiling.auto-stop}}.

When merging is enabled across parallel ranks (tensor, data, pipeline and expert parallelism), SGLang writes individual rank files named `{profile_id}-TP-{tp}-DP-{dp}-PP-{pp}-EP-{ep}.trace.json.gz` beside a merged trace {{claim:sglang.profiling.trace-names}}. For Nsight Systems captures, SGLang uses the same `--capture-range=cudaProfilerApi` pattern so `/start_profile` and `/stop_profile` bracket collection between `cudaProfilerStart()` and `cudaProfilerStop()` {{claim:sglang.profiling.capture-range}}.

## Reading SGLang's `step[...]` labels

Setting `detailed_annotations: true` (off by default) folds per-iteration request and KV-length aggregates into SGLang's `step[...]` markers {{claim:sglang.profiling.detailed-annotations}}, placed directly on the GPU stream beside the kernels {{claim:sglang.profiling.step-marker-track}}. The base label carries `bs` (batch size) for decode steps and `toks` for prefill (`EXTEND`) steps {{claim:sglang.profiling.step-label-base}}. Detailed aggregates are prefixed by phase—`c_` for context (prefill) and `g_` for generation (decode) {{claim:sglang.profiling.step-label-phases}}—with four sums: `sq` (total query tokens), `sqsq` (sum of squared query tokens), `sqsk` (sum of query tokens times KV tokens), and `sk` (total KV tokens) {{claim:sglang.profiling.step-label-sums}}.

- **Prefill (`EXTEND`):** `step[EXTEND bs=1 toks=1025 c_sq=1025 c_sqsq=1050625 c_sqsk=1050625 c_sk=1025]` {{claim:sglang.profiling.step-label-extend}}.
- **Decode (`DECODE`):** `step[DECODE bs=64 g_sq=64 g_sqsq=64 g_sqsk=100032 g_sk=100032]` {{claim:sglang.profiling.step-label-decode}}.
- **Mixed prefill and decode (`MIXED`):** carries `c=` and `g=` request counts and both `c_*` and `g_*` sums {{claim:sglang.profiling.step-label-mixed}}.

SGLang's guide notes that these detailed step labels behave identically in eager and CUDA graph modes {{claim:sglang.profiling.labels-graph-identical}}, so you can read the batch composition straight off the GPU stream even when graphs are on.

## Closing TR3 in the browser

With all six lessons complete, open [Trace attribution](/play/gap-hunt), pick **Every nanosecond** (`attribute`), and run it graded or in **Prove** mode (with your coding agent closed) on three fresh steps to put your `proved` event on record.

:::card
kind: warning
title: Check start_step vs delay_iterations
body: vLLM's `delay_iterations` skips that many worker steps after `/start_profile`; SGLang's `start_step` is an inclusive step index. Always verify which step index your window starts on before comparing two engines.
:::

## Exit check

Two level-two questions on SGLang's capture window and one level-two question on multi-stream launch attribution.

:::item
family: tr3.capture-window
level: 2
count: 2
:::

:::item
family: tr3.launch-and-kernel
level: 2
count: 1
:::
