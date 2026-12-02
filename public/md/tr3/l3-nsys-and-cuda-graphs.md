# nsys and CUDA graphs: node-level traces, and what disappears inside a graph

_Profile a real engine · lesson `tr3.l3` · review · about 30 minutes [estimated]_

Builds on kernelspace: `ks:T0.L6`.

Knowledge components: `tr3.graph-traces`.

In TR2 you saw that a **CUDA graph replay** replaces dozens of individual CPU launch calls with one graph launch, cutting host launch overhead. When you profile that replay with **Nsight Systems (`nsys`)**, what appears on the timeline depends on how `nsys` traces graphs. By default, `nsys` records the whole replay as one opaque item; a **node-level trace** expands that single launch back into every individual kernel node the GPU executed.

Code also adds **NVTX ranges**—named markers wrapped around a step or a layer, such as Mini-SGLang's `Layer_{}`—so you can tell which model layer a kernel came from on a timeline (kernelspace T0.L6). Inside a captured CUDA graph, those markers and Python-source links behave very differently than in eager mode. Start by playing Trace attribution's `graphs` level below: switch between the whole-graph trace and its node-level twin to count the kernels one replay ran.

> **Play.** The game `gap-hunt`, level `graphs`, in `practice` mode. It runs in the lesson. Ask the learner to play it before you discuss it: its reference run stays hidden until the debrief.

## Profiling vLLM with Nsight Systems

When you pass `--profiler-config.profiler cuda` to vLLM, vLLM's profiler wrapper switches from PyTorch's Kineto profiler to `torch.cuda.profiler` start and stop calls **torch.cuda.profiler start and stop** [measured], and turns each step annotation into an NVTX range (`torch.cuda.nvtx.range`) that `nsys` displays **torch.cuda.nvtx.range** [measured].

To capture only the requested window instead of server startup and weight loading, vLLM's profiling guide wraps `vllm serve` under `nsys profile` with `--capture-range=cudaProfilerApi` and `--capture-range-end repeat` **--capture-range=cudaProfilerApi --capture-range-end repeat** [measured]. With `--capture-range`, `nsys` starts recording only when the matching start API is called **starts on the API** [measured]; with `--capture-range-end=repeat`, each stop ends one collection and the next start opens another **repeat[:N][:mode]** [measured]. Driven by `vllm bench serve --profile`, vLLM captures one profile per benchmark run and saves them when the server exits **one profile per run** [measured].

Because vLLM spawns worker processes, the guide advises setting `VLLM_WORKER_MULTIPROC_METHOD=spawn` when profiling with `nsys`, since the default is `fork` **VLLM_WORKER_MULTIPROC_METHOD=spawn** [measured]. Nsight Systems does offer `--trace-fork-before-exec=true` to trace a child between `fork` and `exec`, and both vLLM's and SGLang's guides list it **--trace-fork-before-exec=true --cuda-graph-trace=node** [measured], but NVIDIA's own user guide warns that tracing in that interval relies on undefined behavior and can crash or deadlock the application **may crash** [measured]. For automatic CPU-side PyTorch function annotations, `nsys 2026.5` also accepts `--pytorch=functions-trace` (alongside `autograd-nvtx`, `autograd-shapes-nvtx`, `functions-trace-shapes` and `none`) **--pytorch** [measured].

The command below follows vLLM's guide at `v0.33.0`; the course has not run it on a GPU [unverified]:

```bash
VLLM_WORKER_MULTIPROC_METHOD=spawn nsys profile \
  --capture-range=cudaProfilerApi --capture-range-end repeat \
  --cuda-graph-trace=node \
  vllm serve Qwen/Qwen3-0.6B --profiler-config.profiler cuda
```

## Whole-graph vs node-level traces

With a CUDA driver of `11.7` or newer, Nsight Systems defaults to `--cuda-graph-trace=graph`, tracing each replayed graph as a single whole-graph item to keep overhead low **graph** [measured]. That default is fine for measuring total replay time, but it hides every kernel inside the replay. Switching to `--cuda-graph-trace=node` collects each node's GPU activity inside the replay, at the cost of significant runtime overhead **node** [measured].

Triton's Proton profiler faces the same split: with CUDA graphs enabled, Proton collects replayed kernels only when `proton_graph_attribution: true` is set **proton_graph_attribution** [measured], and vLLM's guide tells you to disable CUDA graphs with `--enforce-eager` if you want a Chrome trace from Proton **--enforce-eager** [measured].

> **Predict `tr3.l3.p1`.** A captured decode graph holds 28 transformer layers with 8 kernels per layer [synthetic]. Under `--cuda-graph-trace=node`, how many kernel spans appear on the GPU stream for one replay of that graph [synthetic]?
>
> The learner commits to a number in `kernels`, graded within a relative tolerance of `0` [estimated] before the reveal. Ask them to commit to an answer and say why before you discuss it.

## What disappears inside a captured graph

A CUDA graph records GPU operations during capture and replays them on the device without re-running the Python loop. As a result, two pieces of attribution vanish during replay:

- **NVTX markers are not emitted during replay** for kernel launches that were captured into a graph **not emitted** [measured]. Nsight Systems projects NVTX ranges by default only for graphs built *while* profiling is already active (`nvtx-live`, zero overhead) **default** [measured]. Because vLLM captures its graphs during server startup—before `--capture-range=cudaProfilerApi` begins—projecting NVTX onto those pre-captured graphs requires the experimental `nvtx-precapture` mode, which adds graph-construction overhead and memory **experimental** [measured].
- **Python-source mapping disappears.** To map a GPU kernel back to the Python call site that launched it, you must run with CUDA graphs disabled **disable CUDA graph to see Python source** [measured].

Because turning graphs on or off changes more than just visibility, attributing a real step uses a paired comparison—one graph-on run (with node-level tracing) and one graph-off run (`--enforce-eager`)—while tracking what else changed between them:

| Mode | What the timeline shows | What disappears | What else changed |
|---|---|---|---|
| Graph off (`--enforce-eager`) | Every individual `cudaLaunchKernel` call, every kernel, NVTX ranges (`Layer_{}`) and Python call stacks | Nothing hidden by graph replay | Host launch overhead is much higher; step wall time and CPU gaps grow, so durations are not the graph-on step's |
| Graph on (`--cuda-graph-trace=graph`) | One whole-graph launch and one combined replay span | Individual kernel spans, NVTX ranges inside the replay, Python-source mapping | Lowest profiler overhead; captures true graph-on launch structure |
| Graph on (`--cuda-graph-trace=node`) | One graph launch on CPU and every individual kernel node on the GPU stream | NVTX ranges (unless `nvtx-precapture`) and Python-source mapping | Significant node-tracing runtime overhead compared with whole-graph mode **node** [measured] |

## Watch out: empty on one stream is not an idle GPU

When you inspect a node-level graph trace or a multi-stream eager trace, a blank stretch on one GPU stream track can look like an idle GPU. It is not—another stream (for example, a copy stream or a second compute stream) may be running a kernel or memory copy at the exact same nanoseconds.

> **Watch out: one empty stream is not an idle GPU.** An empty stretch on one GPU stream is not an idle GPU: a kernel or a copy on another stream may cover it. An interval counts as GPU-idle only when no captured stream has a kernel or a copy in it, and a trace can say that only of what it captured.

## Exit check

Three fresh questions on whole-graph vs node-level traces and what disappears inside a captured graph.

> **Test.** Items from the generator family `tr3.inside-a-graph`, level `1`, `3` per attempt, drawn on fresh seeds in the lesson. Ask the learner to answer before you discuss one.

## Claims cited

- `nsys.capture-range`: With --capture-range, Nsight Systems starts profiling only when the matching start API or hotkey is called. Value starts on the API [measured], checked 2026-11-23 (source: Nsight Systems 2026.5 User Guide (archived) <https://archive.docs.nvidia.com/nsight-systems/2026.5/UserGuide/index.html>, read 2026-11-23).
- `nsys.capture-range-repeat`: With --capture-range-end=repeat, collection stops at the end of a range and each later range starts another collection. Value repeat[:N][:mode] [measured], checked 2026-11-23 (source: Nsight Systems 2026.5 User Guide (archived) <https://archive.docs.nvidia.com/nsight-systems/2026.5/UserGuide/index.html>, read 2026-11-23).
- `nsys.graph-trace-default`: By default Nsight Systems traces a CUDA graph as one item, the graph granularity, when the driver is 11.7 or newer; that lowers overhead. Value graph [measured], checked 2026-11-23 (source: Nsight Systems 2026.5 User Guide (archived) <https://archive.docs.nvidia.com/nsight-systems/2026.5/UserGuide/index.html>, read 2026-11-23).
- `nsys.graph-trace-node`: The node granularity collects the activities of each node of a graph, and the guide warns that it may cause significant runtime overhead. Value node [measured], checked 2026-11-23 (source: Nsight Systems 2026.5 User Guide (archived) <https://archive.docs.nvidia.com/nsight-systems/2026.5/UserGuide/index.html>, read 2026-11-23).
- `nsys.nvtx-live`: By default, Nsight Systems projects NVTX ranges onto CUDA graphs that are built while profiling is active, at no overhead. Value default [measured], checked 2026-11-23 (source: Nsight Systems 2026.5 User Guide (archived) <https://archive.docs.nvidia.com/nsight-systems/2026.5/UserGuide/index.html>, read 2026-11-23).
- `nsys.nvtx-precapture`: For graphs built before collection begins, such as before a cudaProfilerApi capture range starts, the projection mode nvtx-precapture is needed; it is experimental, adds overhead while the graph is built and uses more memory. Value experimental [measured], checked 2026-11-23 (source: Nsight Systems 2026.5 User Guide (archived) <https://archive.docs.nvidia.com/nsight-systems/2026.5/UserGuide/index.html>, read 2026-11-23).
- `nsys.pytorch-annotations`: The --pytorch option turns on automatic annotation of PyTorch functions, with the values autograd-nvtx, autograd-shapes-nvtx, functions-trace, functions-trace-shapes and none. Value --pytorch [measured], checked 2026-11-23 (source: Nsight Systems 2026.5 User Guide (archived) <https://archive.docs.nvidia.com/nsight-systems/2026.5/UserGuide/index.html>, read 2026-11-23).
- `nsys.trace-fork-before-exec`: --trace-fork-before-exec=true traces a child process between fork and exec, which the guide says relies on undefined behavior and might crash or deadlock the application. Value may crash [measured], checked 2026-11-23 (source: Nsight Systems 2026.5 User Guide (archived) <https://archive.docs.nvidia.com/nsight-systems/2026.5/UserGuide/index.html>, read 2026-11-23).
- `sglang.profiling.graph-hides-source`: To find SGLang's Python source from a kernel in the trace, the guide says CUDA graphs must be off. Value disable CUDA graph to see Python source [measured], checked 2026-11-23 (source: SGLang 297e54fd (v0.5.23), docs/docs/developer_guide/benchmark_and_profiling.mdx <https://github.com/sgl-project/sglang/blob/297e54fd105e974cdf401e5b4d20253a22c16f90/docs/docs/developer_guide/benchmark_and_profiling.mdx#L399>, read 2026-11-23).
- `sglang.profiling.nsys-flags`: SGLang's guide starts nsys profile with --trace-fork-before-exec=true and --cuda-graph-trace=node, the same two flags as vLLM's guide. Value --trace-fork-before-exec=true --cuda-graph-trace=node [measured], checked 2026-11-23 (source: SGLang 297e54fd (v0.5.23), docs/docs/developer_guide/benchmark_and_profiling.mdx <https://github.com/sgl-project/sglang/blob/297e54fd105e974cdf401e5b4d20253a22c16f90/docs/docs/developer_guide/benchmark_and_profiling.mdx#L423>, read 2026-11-23).
- `sglang.profiling.nvtx-in-graphs`: NVTX markers are not emitted for kernel launches that a CUDA graph captured. Value not emitted [measured], checked 2026-11-23 (source: SGLang 297e54fd (v0.5.23), docs/docs/developer_guide/benchmark_and_profiling.mdx <https://github.com/sgl-project/sglang/blob/297e54fd105e974cdf401e5b4d20253a22c16f90/docs/docs/developer_guide/benchmark_and_profiling.mdx#L493>, read 2026-11-23).
- `vllm.profiling.cuda-kind-api`: The cuda kind starts and stops collection through torch.cuda.profiler, PyTorch's interface to the CUDA profiler start and stop. Value torch.cuda.profiler start and stop [measured], checked 2026-11-23 (source: vLLM 4ba787ec (v0.33.0), vllm/profiler/wrapper.py <https://github.com/vllm-project/vllm/blob/4ba787ec9959e566d3b587a796dff07673324da5/vllm/profiler/wrapper.py#L690-L696>, read 2026-11-23).
- `vllm.profiling.cuda-range`: With the cuda kind, the annotation becomes an NVTX range, torch.cuda.nvtx.range, which Nsight Systems shows. Value torch.cuda.nvtx.range [measured], checked 2026-11-23 (source: vLLM 4ba787ec (v0.33.0), vllm/profiler/wrapper.py <https://github.com/vllm-project/vllm/blob/4ba787ec9959e566d3b587a796dff07673324da5/vllm/profiler/wrapper.py#L698-L700>, read 2026-11-23).
- `vllm.profiling.nsys-per-run`: With --profile, vLLM captures one profile for each run of vllm bench serve, and the profiles are all saved once the server is killed. Value one profile per run [measured], checked 2026-11-23 (source: vLLM 4ba787ec (v0.33.0), docs/contributing/profiling.md <https://github.com/vllm-project/vllm/blob/4ba787ec9959e566d3b587a796dff07673324da5/docs/contributing/profiling.md#L279>, read 2026-11-23).
- `vllm.profiling.nsys-server-flags`: To profile a server, the guide puts nsys profile in front of vllm serve with --capture-range=cudaProfilerApi and --capture-range-end repeat, and starts vllm serve with the cuda profiler kind. Value --capture-range=cudaProfilerApi --capture-range-end repeat [measured], checked 2026-11-23 (source: vLLM 4ba787ec (v0.33.0), docs/contributing/profiling.md <https://github.com/vllm-project/vllm/blob/4ba787ec9959e566d3b587a796dff07673324da5/docs/contributing/profiling.md#L262-L267>, read 2026-11-23).
- `vllm.profiling.nsys-spawn`: The guide advises setting VLLM_WORKER_MULTIPROC_METHOD=spawn when profiling with nsys, because the default is fork. Value VLLM_WORKER_MULTIPROC_METHOD=spawn [measured], checked 2026-11-23 (source: vLLM 4ba787ec (v0.33.0), docs/contributing/profiling.md <https://github.com/vllm-project/vllm/blob/4ba787ec9959e566d3b587a796dff07673324da5/docs/contributing/profiling.md#L231>, read 2026-11-23).
- `vllm.profiling.proton-chrome-eager`: For a Chrome trace from Proton the guide says to turn CUDA graphs off with --enforce-eager. Value --enforce-eager [measured], checked 2026-11-23 (source: vLLM 4ba787ec (v0.33.0), docs/contributing/profiling.md <https://github.com/vllm-project/vllm/blob/4ba787ec9959e566d3b587a796dff07673324da5/docs/contributing/profiling.md#L186>, read 2026-11-23).
- `vllm.profiling.proton-graph-attribution`: With CUDA graphs on, Proton collects the kernels of replayed graphs only when proton_graph_attribution is true. Value proton_graph_attribution [measured], checked 2026-11-23 (source: vLLM 4ba787ec (v0.33.0), docs/contributing/profiling.md <https://github.com/vllm-project/vllm/blob/4ba787ec9959e566d3b587a796dff07673324da5/docs/contributing/profiling.md#L184-L185>, read 2026-11-23).
