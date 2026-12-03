---
id: tr3.l2
module: tr3
title: "Capturing vLLM at v0.33.0: `--profiler-config`, a chosen step window, Perfetto"
status: review
minutes: 20
lanes: [B]
kcs: [tr3.capture-window, tr3.provider-preflight]
builds_on: [ks:T5.L10, ks:T7.L2]
---

Profiling a whole server run produces a huge file and drags inference down, so a real capture records only a small, chosen window of steady-state steps. The first steps of a run are not a step's normal time because one-time setup such as JIT compilation and cache fill runs there; cutting warm-up before you measure is covered in {{ks:T7.L2}} (and in detail later in TR8's second lesson).

At vLLM `v0.33.0`, you turn profiling on at server start with `--profiler-config` {{claim:vllm.profiling.config-flag}}, choose a profiler kind (`torch`, `cuda` or `proton`) {{claim:vllm.profiling.kinds}}, and bracket the steps you want over HTTP with `/start_profile` and `/stop_profile` {{claim:vllm.profiling.start-stop-http}}. Two fields on `/start_profile` pick the window: `delay_iterations` skips warm-up worker steps before recording begins {{claim:vllm.profiling.delay-iterations}}, and `max_iterations` caps how many recorded steps the capture holds {{claim:vllm.profiling.max-iterations}}.

Open the synthetic trace below and mark a steady-state stretch to practice reading a step window before we set the flags on vLLM.

:::trace
id: tr3-l2-window
seed: 11
tasks: [capture-window]
:::

## Turning the torch profiler on in vLLM

vLLM added `--profiler-config` in `v0.13.0` {{claim:vllm.profiling.config-since}}. Its `ProfilerKind` takes one of three values: `torch` (the PyTorch profiler), `cuda` (CUDA profiler start/stop calls for NVIDIA Nsight Systems, covered in the next lesson) or `proton` (Triton's kernel profiler) {{claim:vllm.profiling.kinds}}. For medium-overhead profiling with stack traces, shapes and memory events, the guide recommends the PyTorch profiler (`torch`) while warning that those features add overhead and are not for benchmarking {{claim:vllm.profiling.choose-torch}}.

When you pick `torch`, vLLM refuses to start unless `torch_profiler_dir` is set so the worker knows where to write traces {{claim:vllm.profiling.torch-needs-dir}}. By default, the profiler records both `CPU` and `CUDA` activities on NVIDIA GPUs (and `CPU` alone on a CPU host) {{claim:vllm.profiling.activities-default}}. Passing only `["CUDA"]` drops CPU annotations and the `AsyncLLM` frontend CPU trace, cutting both overhead and file size when you only need device kernels {{claim:vllm.profiling.cuda-only-activity}}. When driving the server with `vllm bench serve`, the `--profile` flag toggles profiling for the benchmark run {{claim:vllm.profiling.bench-profile-flag}}.

The example command below follows vLLM's profiling guide at `v0.33.0`; the course has not run it on a GPU [unverified]:

```bash
vllm serve Qwen/Qwen3-0.6B \
  --profiler-config '{"profiler": "torch", "torch_profiler_dir": "./traces"}'
```

## Choosing the exact step window

Every worker iteration runs through `annotate_profile`, which wraps `model_runner.execute_model` {{claim:vllm.profiling.annotation-wraps-execute}} and calls `self.profiler.step()` once per worker iteration, whether or not collection is active {{claim:vllm.profiling.annotation-counts-step}}. With the `torch` kind, that annotation becomes a `torch.profiler.record_function` range while the profiler is running and recording CPU activity {{claim:vllm.profiling.torch-range}}. Detailed annotations expand the step name to include scheduled tokens and per-phase sums (unpacked in the last lesson beside SGLang's step labels) {{claim:vllm.profiling.step-annotation-detailed}}.

Two mechanisms control which steps land in the trace:

1. **HTTP session bounds (`delay_iterations`, `max_iterations`).** When you `POST /start_profile`, vLLM starts counting worker iterations from zero. If `delay_iterations` is positive, the profiler begins when the active iteration count equals `delay_iterations` {{claim:vllm.profiling.delay-counts-steps}}. Once running, it stops itself once `max_iterations` recorded iterations have completed (`0` means no limit) {{claim:vllm.profiling.max-iterations}} {{claim:vllm.profiling.max-stops}}. Warm-up iterations where data is discarded do not count toward `max_iterations` {{claim:vllm.profiling.warmup-not-counted}}.
2. **PyTorch profiler schedule (`wait_iterations`, `warmup_iterations`, `active_iterations`).** PyTorch's `torch.profiler.schedule` skips `skip_first`, waits for `wait`, warms up for `warmup` and records for `active` steps {{claim:torch.profiler.schedule-order}}, and warns that a zero warm-up can skew results {{claim:torch.profiler.warmup-skew}}. In vLLM, `warmup_iterations` defaults to `0` (schedule disabled, recording every iteration) {{claim:vllm.profiling.warmup-default}} and `active_iterations` defaults to `5` {{claim:vllm.profiling.active-default}}. vLLM builds a schedule only when `warmup_iterations` or `wait_iterations` is above zero {{claim:vllm.profiling.schedule-built}}, and runs one cycle (`skip_first=0`, `repeat=1`) {{claim:vllm.profiling.schedule-once}}. During warm-up the profiler runs but discards its data {{claim:vllm.profiling.warmup-discarded}}.

:::predict
id: tr3.l2.p1
reveal: at-commit
kcs: [tr3.capture-window]
prompt: "You send `/start_profile` with `delay_iterations` set to 4 and `max_iterations` set to 6 (with schedule warm-up left at its default of 0) [synthetic]. In total, how many worker steps does the capture record?"
answer:
  kind: numeric
  unit: "steps"
  rel_tol: 0
:::

Keep three operational details in mind when stopping a session:

- **Always call `/stop_profile`.** Even after the worker reaches `max_iterations` and pauses itself, starting a second session before stopping the first returns HTTP `409` {{claim:vllm.profiling.second-start}}.
- **Frontend vs worker.** The `delay_iterations` and `max_iterations` bounds apply to the worker, not to the `AsyncLLM` frontend CPU profiler, which records continuously from `/start_profile` until `/stop_profile` {{claim:vllm.profiling.frontend-whole-range}}.
- **Keep captures small.** Stopping the profiler flushes trace files to disk; vLLM's guide reports that flushing about 100 requests on a 70B Llama took about 10 minutes on an H100 [unverified] {{claim:vllm.profiling.flush-time}}.

## Trace file names, privacy and Perfetto

Each worker writes a file named after its rank (`rank0.<id>.pt.trace.json.gz`) beside a summary table {{claim:vllm.profiling.trace-name}}, following PyTorch's tensorboard trace handler convention (`{worker_name}.{time_ns}.pt.trace.json`, plus `.gz` when gzipped) {{claim:torch.profiler.trace-file-name}}. When no worker name is given, PyTorch defaults to `[hostname]_[pid]` {{claim:torch.profiler.worker-name-default}}—which is what vLLM's `AsyncLLM` frontend CPU trace uses {{claim:vllm.profiling.frontend-trace-name}}. If you share a frontend trace, check or strip the filename and header so you do not leak your host's name. Setting `profile_prefix` prepends a prefix to both the trace and summary filenames so consecutive sessions do not overwrite each other {{claim:vllm.profiling.prefix-name}}.

Because the `.pt.trace.json.gz` file is Chrome JSON, Perfetto opens it directly in the browser without conversion {{claim:perfetto.chrome-json.direct}}.

## Provider preflight: check the host before you capture

On a rented GPU container, three host checks decide whether a profiling run can even start:

1. **NVIDIA driver for `CUDA 13` wheels.** vLLM's release notes at `v0.33.0` ship `CUDA 13.0` wheels, and its install document states that `CUDA 13` requires an `R580` or newer host driver {{claim:vllm.install.cuda13-driver}}. (The install page still mentions `CUDA 12.9` as a default elsewhere, disagreeing with the release notes; the course follows the release notes for wheels and the install page for the `R580` driver line {{claim:vllm.install.doc-default-cuda}}.) Container compatibility mode supports `R535` and `R570` host drivers {{claim:vllm.install.compat-drivers}}, but only on select professional and datacenter GPUs—a consumer GeForce card cannot rely on it {{claim:vllm.install.compat-gpus}}.
2. **`/proc/sys/kernel/perf_event_paranoid`.** Nsight Systems needs `perf_event_paranoid` at `2` or lower for CPU sampling {{claim:nsys.paranoid-level}}. At level `2`, samples are missed whenever the workload executes kernel-mode code during a system call, leaving gaps in CPU sampling {{claim:nsys.paranoid-2-gaps}}. Inside a container, this sysctl must be permissive enough on the host and `perf_event_open` must be allowed; an unprivileged container cannot lower it itself {{claim:nsys.paranoid-host-container}}.
3. **Actual GPU model.** Always record `nvidia-smi --query-gpu=name --format=csv,noheader` in your run provenance rather than trusting the provider's request string: some cloud providers may silently schedule a larger GPU unless you pin the exact SKU.

:::card
kind: warning
title: Check the host first
body: Before spending GPU time on a capture, check the driver version (`R580` or newer for `CUDA 13`), read `/proc/sys/kernel/perf_event_paranoid` (`2` or lower for nsys CPU sampling), and log the actual GPU name.
:::

**Go deeper:** For finding the most expensive kernel with Triton's Proton profiler, see the section [Find the Most Expensive Kernel with Proton](https://github.com/mlc-ai/modern-gpu-programming-for-mlsys/blob/3a24144defa6da03d4ab8a1dfcf513b18007d15f/appendix/benchmarking_gpu_kernels.md) in the MLC measuring appendix.

## Exit check

Two fresh questions on vLLM's capture window and one on provider preflight.

:::item
family: tr3.capture-window
level: 1
count: 2
:::

:::item
family: tr3.provider-preflight
level: 1
count: 1
:::
