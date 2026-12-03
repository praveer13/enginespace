# SGLang's profiler and its step labels: the same workload in two engines

_Profile a real engine · lesson `tr3.l6` · review · about 11 minutes [estimated]_

Builds on kernelspace: `ks:T5.L10`, `ks:T5.L3`.

Knowledge components: `tr3.capture-window`, `tr3.trace-anatomy`.

The trace grammar of this module is engine-independent: tracks, spans, correlation ids, flows and the step partition work identically in vLLM and SGLang (kernelspace T5.L10, kernelspace T5.L3). What changes between engines is how you arm the profiler and how each engine labels a step on the timeline.

Consider one decode step shown under each engine's step label format:

- **vLLM (`v0.33.0`):** `execute_context_0(0)_generation_64(64)` **execute_context_ then _generation_** [measured]
- **SGLang (`v0.5.23`, detailed annotations on):** `step[DECODE bs=64 g_sq=64 g_sqsq=64 g_sqsk=100032 g_sk=100032]` **step[DECODE bs=64 g_sq=64 g_sqsq=64 g_sqsk=100032 g_sk=100032]** [measured]

> **Predict `tr3.l6.p1`.** From the SGLang decode label `step[DECODE bs=64 g_sq=64 g_sqsq=64 g_sqsk=100032 g_sk=100032]`, how many sequences did this step decode?
>
> The learner commits to a number in `sequences`, graded within a relative tolerance of `0` [estimated] before the reveal. Ask them to commit to an answer and say why before you discuss it.

## Arming SGLang's torch profiler

In SGLang `v0.5.23`, `/start_profile` writes traces into the `output_dir` you pass, falling back to `SGLANG_TORCH_PROFILER_DIR` and then `/tmp` if neither is set **/tmp** [measured]. Two fields pick the step window:

- **`start_step` (inclusive):** the step number at which profiling starts, used to skip warm-up iterations **inclusive** [measured].
- **`num_steps`:** how many steps to profile **steps to profile** [measured]. With `start_step=3` and `num_steps=10`, SGLang captures steps `3` through `12` (`10` steps total) **10 steps** [measured]. Unlike vLLM's HTTP session—which requires `/stop_profile` even after `max_iterations`—when `num_steps` is set, SGLang stops profiling automatically after that many steps, and `/stop_profile` is needed only when `num_steps` is omitted **stops after num_steps** [measured].

When merging is enabled across parallel ranks (tensor, data, pipeline and expert parallelism), SGLang writes individual rank files named `{profile_id}-TP-{tp}-DP-{dp}-PP-{pp}-EP-{ep}.trace.json.gz` beside a merged trace **{profile_id}-TP-{tp}-DP-{dp}-PP-{pp}-EP-{ep}.trace.json.gz** [measured]. For Nsight Systems captures, SGLang uses the same `--capture-range=cudaProfilerApi` pattern so `/start_profile` and `/stop_profile` bracket collection between `cudaProfilerStart()` and `cudaProfilerStop()` **cudaProfilerApi** [measured].

## Reading SGLang's `step[...]` labels

Setting `detailed_annotations: true` (off by default) folds per-iteration request and KV-length aggregates into SGLang's `step[...]` markers **off by default** [measured], placed directly on the GPU stream beside the kernels **the GPU stream** [measured]. The base label carries `bs` (batch size) for decode steps and `toks` for prefill (`EXTEND`) steps **bs for decode, toks for prefill** [measured]. Detailed aggregates are prefixed by phase—`c_` for context (prefill) and `g_` for generation (decode) **c_ and g_** [measured]—with four sums: `sq` (total query tokens), `sqsq` (sum of squared query tokens), `sqsk` (sum of query tokens times KV tokens), and `sk` (total KV tokens) **sq, sqsq, sqsk, sk** [measured].

- **Prefill (`EXTEND`):** `step[EXTEND bs=1 toks=1025 c_sq=1025 c_sqsq=1050625 c_sqsk=1050625 c_sk=1025]` **step[EXTEND bs=1 toks=1025 c_sq=1025 c_sqsq=1050625 c_sqsk=1050625 c_sk=1025]** [measured].
- **Decode (`DECODE`):** `step[DECODE bs=64 g_sq=64 g_sqsq=64 g_sqsk=100032 g_sk=100032]` **step[DECODE bs=64 g_sq=64 g_sqsq=64 g_sqsk=100032 g_sk=100032]** [measured].
- **Mixed prefill and decode (`MIXED`):** carries `c=` and `g=` request counts and both `c_*` and `g_*` sums **step[MIXED ...]** [measured].

SGLang's guide notes that these detailed step labels behave identically in eager and CUDA graph modes **same in eager and graph modes** [measured], so you can read the batch composition straight off the GPU stream even when graphs are on.

## Closing TR3 in the browser

With all six lessons complete, open [Trace attribution](/play/gap-hunt), pick **Every nanosecond** (`attribute`), and run it graded or in **Prove** mode (with your coding agent closed) on three fresh steps to put your `proved` event on record.

> **Check start_step vs delay_iterations.** vLLM's `delay_iterations` skips that many worker steps after `/start_profile`; SGLang's `start_step` is an inclusive step index. Always verify which step index your window starts on before comparing two engines.

## Exit check

Two level-two questions on SGLang's capture window and one level-two question on multi-stream launch attribution.

> **Test.** Items from the generator family `tr3.capture-window`, level `2`, `2` per attempt, drawn on fresh seeds in the lesson. Ask the learner to answer before you discuss one.

> **Test.** Items from the generator family `tr3.launch-and-kernel`, level `2`, `1` per attempt, drawn on fresh seeds in the lesson. Ask the learner to answer before you discuss one.

## Claims cited

- `sglang.profiling.auto-stop`: If num_steps is given, SGLang stops profiling after that many steps; /stop_profile is needed only without it. Value stops after num_steps [measured], checked 2026-11-23 (source: SGLang 297e54fd (v0.5.23), docs/docs/developer_guide/benchmark_and_profiling.mdx <https://github.com/sgl-project/sglang/blob/297e54fd105e974cdf401e5b4d20253a22c16f90/docs/docs/developer_guide/benchmark_and_profiling.mdx#L275>, read 2026-11-23).
- `sglang.profiling.capture-range`: In SGLang's layer-wise NVTX example, an Nsight Systems capture range of cudaProfilerApi captures only between cudaProfilerStart() and cudaProfilerStop(), which /start_profile and /stop_profile trigger. Value cudaProfilerApi [measured], checked 2026-11-23 (source: SGLang 297e54fd (v0.5.23), docs/docs/developer_guide/benchmark_and_profiling.mdx <https://github.com/sgl-project/sglang/blob/297e54fd105e974cdf401e5b4d20253a22c16f90/docs/docs/developer_guide/benchmark_and_profiling.mdx#L523>, read 2026-11-23).
- `sglang.profiling.detailed-annotations`: detailed_annotations folds per-iteration request and KV-length sums into the step[...] markers of the trace, and is off by default. Value off by default [measured], checked 2026-11-23 (source: SGLang 297e54fd (v0.5.23), docs/docs/developer_guide/benchmark_and_profiling.mdx <https://github.com/sgl-project/sglang/blob/297e54fd105e974cdf401e5b4d20253a22c16f90/docs/docs/developer_guide/benchmark_and_profiling.mdx#L202>, read 2026-11-23).
- `sglang.profiling.dir-default`: If /start_profile does not name an output_dir, SGLang uses the SGLANG_TORCH_PROFILER_DIR environment variable, and /tmp if that is not set. Value /tmp [measured], checked 2026-11-23 (source: SGLang 297e54fd (v0.5.23), docs/docs/developer_guide/benchmark_and_profiling.mdx <https://github.com/sgl-project/sglang/blob/297e54fd105e974cdf401e5b4d20253a22c16f90/docs/docs/developer_guide/benchmark_and_profiling.mdx#L197>, read 2026-11-23).
- `sglang.profiling.labels-graph-identical`: The guide says the detailed labels behave identically in eager and CUDA graph modes. Value same in eager and graph modes [measured], checked 2026-11-23 (source: SGLang 297e54fd (v0.5.23), docs/docs/developer_guide/benchmark_and_profiling.mdx <https://github.com/sgl-project/sglang/blob/297e54fd105e974cdf401e5b4d20253a22c16f90/docs/docs/developer_guide/benchmark_and_profiling.mdx#L264>, read 2026-11-23).
- `sglang.profiling.num-steps`: num_steps is the number of steps to profile, and without it profiling continues until /stop_profile. Value steps to profile [measured], checked 2026-11-23 (source: SGLang 297e54fd (v0.5.23), docs/docs/developer_guide/benchmark_and_profiling.mdx <https://github.com/sgl-project/sglang/blob/297e54fd105e974cdf401e5b4d20253a22c16f90/docs/docs/developer_guide/benchmark_and_profiling.mdx#L198>, read 2026-11-23).
- `sglang.profiling.start-step`: start_step is the step at which profiling starts, inclusive, and is for skipping warm-up iterations. Value inclusive [measured], checked 2026-11-23 (source: SGLang 297e54fd (v0.5.23), docs/docs/developer_guide/benchmark_and_profiling.mdx <https://github.com/sgl-project/sglang/blob/297e54fd105e974cdf401e5b4d20253a22c16f90/docs/docs/developer_guide/benchmark_and_profiling.mdx#L199>, read 2026-11-23).
- `sglang.profiling.step-label-base`: The guide calls the step marker's own label the base label, and says it holds bs for a decode step and toks for a prefill step. Value bs for decode, toks for prefill [measured], checked 2026-11-23 (source: SGLang 297e54fd (v0.5.23), docs/docs/developer_guide/benchmark_and_profiling.mdx <https://github.com/sgl-project/sglang/blob/297e54fd105e974cdf401e5b4d20253a22c16f90/docs/docs/developer_guide/benchmark_and_profiling.mdx#L231>, read 2026-11-23).
- `sglang.profiling.step-label-decode`: The guide's example of a decode step's label. Value step[DECODE bs=64 g_sq=64 g_sqsq=64 g_sqsk=100032 g_sk=100032] [measured], checked 2026-11-23 (source: SGLang 297e54fd (v0.5.23), docs/docs/developer_guide/benchmark_and_profiling.mdx <https://github.com/sgl-project/sglang/blob/297e54fd105e974cdf401e5b4d20253a22c16f90/docs/docs/developer_guide/benchmark_and_profiling.mdx#L242>, read 2026-11-23).
- `sglang.profiling.step-label-extend`: The guide's example of a prefill step's label. Value step[EXTEND bs=1 toks=1025 c_sq=1025 c_sqsq=1050625 c_sqsk=1050625 c_sk=1025] [measured], checked 2026-11-23 (source: SGLang 297e54fd (v0.5.23), docs/docs/developer_guide/benchmark_and_profiling.mdx <https://github.com/sgl-project/sglang/blob/297e54fd105e974cdf401e5b4d20253a22c16f90/docs/docs/developer_guide/benchmark_and_profiling.mdx#L241>, read 2026-11-23).
- `sglang.profiling.step-label-mixed`: The guide's example of a step that holds both prefill and decode requests, with c= and g= request counts and both groups of sums. Value step[MIXED ...] [measured], checked 2026-11-23 (source: SGLang 297e54fd (v0.5.23), docs/docs/developer_guide/benchmark_and_profiling.mdx <https://github.com/sgl-project/sglang/blob/297e54fd105e974cdf401e5b4d20253a22c16f90/docs/docs/developer_guide/benchmark_and_profiling.mdx#L243>, read 2026-11-23).
- `sglang.profiling.step-label-phases`: The detailed sums are prefixed by phase: c_ for context (prefill) and g_ for generation (decode). Value c_ and g_ [measured], checked 2026-11-23 (source: SGLang 297e54fd (v0.5.23), docs/docs/developer_guide/benchmark_and_profiling.mdx <https://github.com/sgl-project/sglang/blob/297e54fd105e974cdf401e5b4d20253a22c16f90/docs/docs/developer_guide/benchmark_and_profiling.mdx#L231>, read 2026-11-23).
- `sglang.profiling.step-label-sums`: The four sums are the total query tokens, the sum of squared query tokens, the sum of query tokens times KV tokens, and the total KV tokens. Value sq, sqsq, sqsk, sk [measured], checked 2026-11-23 (source: SGLang 297e54fd (v0.5.23), docs/docs/developer_guide/benchmark_and_profiling.mdx <https://github.com/sgl-project/sglang/blob/297e54fd105e974cdf401e5b4d20253a22c16f90/docs/docs/developer_guide/benchmark_and_profiling.mdx#L233-L236>, read 2026-11-23).
- `sglang.profiling.step-marker-track`: With detailed annotations on, SGLang's step marker on the GPU stream carries the request and KV-length distribution of that step, next to the kernels. Value the GPU stream [measured], checked 2026-11-23 (source: SGLang 297e54fd (v0.5.23), docs/docs/developer_guide/benchmark_and_profiling.mdx <https://github.com/sgl-project/sglang/blob/297e54fd105e974cdf401e5b4d20253a22c16f90/docs/docs/developer_guide/benchmark_and_profiling.mdx#L229>, read 2026-11-23).
- `sglang.profiling.step-range`: With start_step 3 and num_steps 10, SGLang profiles steps 3 to 12, ten steps. Value 10 steps [measured], checked 2026-11-23 (source: SGLang 297e54fd (v0.5.23), docs/docs/developer_guide/benchmark_and_profiling.mdx <https://github.com/sgl-project/sglang/blob/297e54fd105e974cdf401e5b4d20253a22c16f90/docs/docs/developer_guide/benchmark_and_profiling.mdx#L204>, read 2026-11-23).
- `sglang.profiling.trace-names`: With merging, SGLang writes one trace for each rank, named with the profile id and the tensor, data, pipeline and expert parallel ranks, and a merged trace beside them. Value {profile_id}-TP-{tp}-DP-{dp}-PP-{pp}-EP-{ep}.trace.json.gz [measured], checked 2026-11-23 (source: SGLang 297e54fd (v0.5.23), docs/docs/developer_guide/benchmark_and_profiling.mdx <https://github.com/sgl-project/sglang/blob/297e54fd105e974cdf401e5b4d20253a22c16f90/docs/docs/developer_guide/benchmark_and_profiling.mdx#L337-L338>, read 2026-11-23).
- `vllm.profiling.step-annotation`: Unless detailed annotations are on, a profiled worker step is wrapped in a range named execute_context_, the number of context requests and their tokens in brackets, then _generation_ and the same two numbers for generation requests. Value execute_context_ then _generation_ [measured], checked 2026-11-23 (source: vLLM 4ba787ec (v0.33.0), vllm/v1/worker/gpu_worker.py <https://github.com/vllm-project/vllm/blob/4ba787ec9959e566d3b587a796dff07673324da5/vllm/v1/worker/gpu_worker.py#L1309-L1322>, read 2026-11-23).
