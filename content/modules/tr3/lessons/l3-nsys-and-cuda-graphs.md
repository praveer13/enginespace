---
id: tr3.l3
module: tr3
title: "nsys and CUDA graphs: node-level traces, and what disappears inside a graph"
status: review
minutes: 30
lanes: [B]
kcs: [tr3.graph-traces]
builds_on: [ks:T0.L6]
---

In TR2 you saw that a **CUDA graph replay** replaces dozens of individual CPU launch calls with one graph launch, cutting host launch overhead. When you profile that replay with **Nsight Systems (`nsys`)**, what appears on the timeline depends on how `nsys` traces graphs. By default, `nsys` records the whole replay as one opaque item; a **node-level trace** expands that single launch back into every individual kernel node the GPU executed.

Code also adds **NVTX ranges**—named markers wrapped around a step or a layer, such as Mini-SGLang's `Layer_{}`—so you can tell which model layer a kernel came from on a timeline ({{ks:T0.L6}}). Inside a captured CUDA graph, those markers and Python-source links behave very differently than in eager mode. Start by playing Trace attribution's `graphs` level below: switch between the whole-graph trace and its node-level twin to count the kernels one replay ran.

:::game
id: gap-hunt
level: graphs
mode: practice
:::

## Profiling vLLM with Nsight Systems

When you pass `--profiler-config.profiler cuda` to vLLM, vLLM's profiler wrapper switches from PyTorch's Kineto profiler to `torch.cuda.profiler` start and stop calls {{claim:vllm.profiling.cuda-kind-api}}, and turns each step annotation into an NVTX range (`torch.cuda.nvtx.range`) that `nsys` displays {{claim:vllm.profiling.cuda-range}}.

To capture only the requested window instead of server startup and weight loading, vLLM's profiling guide wraps `vllm serve` under `nsys profile` with `--capture-range=cudaProfilerApi` and `--capture-range-end repeat` {{claim:vllm.profiling.nsys-server-flags}}. With `--capture-range`, `nsys` starts recording only when the matching start API is called {{claim:nsys.capture-range}}; with `--capture-range-end=repeat`, each stop ends one collection and the next start opens another {{claim:nsys.capture-range-repeat}}. Driven by `vllm bench serve --profile`, vLLM captures one profile per benchmark run and saves them when the server exits {{claim:vllm.profiling.nsys-per-run}}.

Because vLLM spawns worker processes, the guide advises setting `VLLM_WORKER_MULTIPROC_METHOD=spawn` when profiling with `nsys`, since the default is `fork` {{claim:vllm.profiling.nsys-spawn}}. Nsight Systems does offer `--trace-fork-before-exec=true` to trace a child between `fork` and `exec`, and both vLLM's and SGLang's guides list it {{claim:sglang.profiling.nsys-flags}}, but NVIDIA's own user guide warns that tracing in that interval relies on undefined behavior and can crash or deadlock the application {{claim:nsys.trace-fork-before-exec}}. For automatic CPU-side PyTorch function annotations, `nsys 2026.5` also accepts `--pytorch=functions-trace` (alongside `autograd-nvtx`, `autograd-shapes-nvtx`, `functions-trace-shapes` and `none`) {{claim:nsys.pytorch-annotations}}.

The command below follows vLLM's guide at `v0.33.0`; the course has not run it on a GPU [unverified]:

```bash
VLLM_WORKER_MULTIPROC_METHOD=spawn nsys profile \
  --capture-range=cudaProfilerApi --capture-range-end repeat \
  --cuda-graph-trace=node \
  vllm serve Qwen/Qwen3-0.6B --profiler-config.profiler cuda
```

## Whole-graph vs node-level traces

With a CUDA driver of `11.7` or newer, Nsight Systems defaults to `--cuda-graph-trace=graph`, tracing each replayed graph as a single whole-graph item to keep overhead low {{claim:nsys.graph-trace-default}}. That default is fine for measuring total replay time, but it hides every kernel inside the replay. Switching to `--cuda-graph-trace=node` collects each node's GPU activity inside the replay, at the cost of significant runtime overhead {{claim:nsys.graph-trace-node}}.

Triton's Proton profiler faces the same split: with CUDA graphs enabled, Proton collects replayed kernels only when `proton_graph_attribution: true` is set {{claim:vllm.profiling.proton-graph-attribution}}, and vLLM's guide tells you to disable CUDA graphs with `--enforce-eager` if you want a Chrome trace from Proton {{claim:vllm.profiling.proton-chrome-eager}}.

:::predict
id: tr3.l3.p1
reveal: at-commit
kcs: [tr3.graph-traces]
prompt: "A captured decode graph holds 28 transformer layers with 8 kernels per layer [synthetic]. Under `--cuda-graph-trace=node`, how many kernel spans appear on the GPU stream for one replay of that graph [synthetic]?"
answer:
  kind: numeric
  unit: "kernels"
  rel_tol: 0
:::

## What disappears inside a captured graph

A CUDA graph records GPU operations during capture and replays them on the device without re-running the Python loop. As a result, two pieces of attribution vanish during replay:

- **NVTX markers are not emitted during replay** for kernel launches that were captured into a graph {{claim:sglang.profiling.nvtx-in-graphs}}. Nsight Systems projects NVTX ranges by default only for graphs built *while* profiling is already active (`nvtx-live`, zero overhead) {{claim:nsys.nvtx-live}}. Because vLLM captures its graphs during server startup—before `--capture-range=cudaProfilerApi` begins—projecting NVTX onto those pre-captured graphs requires the experimental `nvtx-precapture` mode, which adds graph-construction overhead and memory {{claim:nsys.nvtx-precapture}}.
- **Python-source mapping disappears.** To map a GPU kernel back to the Python call site that launched it, you must run with CUDA graphs disabled {{claim:sglang.profiling.graph-hides-source}}.

Because turning graphs on or off changes more than just visibility, attributing a real step uses a paired comparison—one graph-on run (with node-level tracing) and one graph-off run (`--enforce-eager`)—while tracking what else changed between them:

| Mode | What the timeline shows | What disappears | What else changed |
|---|---|---|---|
| Graph off (`--enforce-eager`) | Every individual `cudaLaunchKernel` call, every kernel, NVTX ranges (`Layer_{}`) and Python call stacks | Nothing hidden by graph replay | Host launch overhead is much higher; step wall time and CPU gaps grow, so durations are not the graph-on step's |
| Graph on (`--cuda-graph-trace=graph`) | One whole-graph launch and one combined replay span | Individual kernel spans, NVTX ranges inside the replay, Python-source mapping | Lowest profiler overhead; captures true graph-on launch structure |
| Graph on (`--cuda-graph-trace=node`) | One graph launch on CPU and every individual kernel node on the GPU stream | NVTX ranges (unless `nvtx-precapture`) and Python-source mapping | Significant node-tracing runtime overhead compared with whole-graph mode {{claim:nsys.graph-trace-node}} |

## Watch out: empty on one stream is not an idle GPU

When you inspect a node-level graph trace or a multi-stream eager trace, a blank stretch on one GPU stream track can look like an idle GPU. It is not—another stream (for example, a copy stream or a second compute stream) may be running a kernel or memory copy at the exact same nanoseconds.

:::card
kind: warning
title: "Watch out: one empty stream is not an idle GPU"
body: "An empty stretch on one GPU stream is not an idle GPU: a kernel or a copy on another stream may cover it. An interval counts as GPU-idle only when no captured stream has a kernel or a copy in it, and a trace can say that only of what it captured."
:::

## Exit check

Three fresh questions on whole-graph vs node-level traces and what disappears inside a captured graph.

:::item
family: tr3.inside-a-graph
level: 1
count: 3
:::
