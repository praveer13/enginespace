# W2-T21: capturing the owner's reference traces, and taking them in

This is the owner's step, and it is not part of the kit. It runs on two rented GPU pods: one RTX 4090 pod and one H100 pod, capturing O-5's 6 to 10 reference traces of the pinned engines (`vLLM v0.33.0` and `SGLang v0.5.23`, `course.lock.json`). Nothing here has run on a real pod yet, so every profiler command and every wall time below is `[unverified]` or `[estimated]` until you run it. No provider price is named here.

This runbook captures and checks the `trace@1` files only. Gap annotations for Trace attribution's `pinned` level are left out of this runbook: they belong to `gap-hunt`'s `pinned` level once these traces exist, and this task adds no annotation schema.

> **Kit version hazard:** until the course is published, `bun scripts/pack-kit.ts` replaces the grader's `sourceSha256` on each repack. Any lab receipt you capture for the course must be produced with the kit built from the exact tip you merged into `main`, or the site's rule 5 will reject its `sourceSha256`.

The session never asks you to paste a token or a key into a file. Your pod account and SSH key stay with your provider and your own computer. Both `enginespace trace check` (on the pod) and `bun scripts/traces-intake.ts` (on your computer) sweep every string for host names, user names, absolute paths, UUIDs, and IP or MAC addresses, and refuse a file that holds any of them.

---

## Step 0: check the pod before starting any capture `[estimated 5 minutes]`

Check the pod container first, in this order, and stop at the first failure (same preflight as `docs/owner/W2-T12-smoke.md`):

```bash
nvidia-smi --query-gpu=name,driver_version,memory.total --format=csv
nvidia-smi | head -n 4
df -h . | tail -n 1
python3 --version
nsys --version
nsys status --environment
```

| Check | What passes | If it fails |
|---|---|---|
| GPU and driver (`nvidia-smi`) | The requested GPU (RTX 4090 or H100) and driver `>= 580` for the CUDA 13 wheels | Stop the pod and deploy another; a container cannot install a host driver |
| CUDA runtime (`nvidia-smi` header) | CUDA `13.0` or newer | Same as above (or fall back to the `v0.32.0` CUDA 12.9 pin per `course.lock.json` and D-035) |
| Free disk (`df`) | At least 40 GB free `[estimated, arbitrary]` for environment wheels, model weights, and profiler dumps | Redeploy with a larger container disk |
| Python | `3.11` to `3.14` (`3.11` or `3.12` for `nano-vllm`) | Use an image matching `labs/runners/runpod.md` |
| `nsys` inside the container | `nsys --version` prints a version and `nsys status --environment` reports no failed check `[unverified]` | Follow the fallback order immediately below |

### `nsys` fallback order inside a container

Try these in order if `nsys` is missing or `nsys status --environment` fails (such as `perf_event_paranoid` blocking CPU sampling):

1. Disable CPU sampling and context-switch tracing so `nsys` asks less of the container:
   `nsys profile --sample=none --cpuctxsw=none ...` `[unverified]`.
2. Try a container image from your provider's PyTorch template that ships `nsys` `[unverified]`.
3. Drop `nsys` for this session and capture with the PyTorch profiler only (`enginespace trace export --format torch`). Record which fallback was needed so TR3's lab page reflects what real rental containers allow.

Do not start the H100 pod until the 4090 pod has passed Step 0 and produced at least one clean checked trace.

---

## Step 1: O-5 workloads and profiler commands `[estimated 60 to 120 minutes per pod]`

Target count (O-5 default): **6 to 10 traces total** across the RTX 4090 and H100 pods `[estimated]`. Keep each capture window short (3 to 8 decode/mixed steps after warm-up): vLLM's profiling guide notes that flushing a large torch trace can take many minutes (`vllm.profiling.flush-time`, `[unverified]`).

### Suggested workload matrix (6 to 10 traces) `[estimated]`

| # | Pod GPU | Engine (pin) | Regime / toggle | Profiler | Purpose |
|---|---|---|---|---|---|
| 1 | RTX 4090 | vLLM `0.33.0` | Decode-heavy batch, CUDA graphs **on** (default) | torch profiler | Baseline graph replay + step partition |
| 2 | RTX 4090 | vLLM `0.33.0` | Same workload, CUDA graphs **off** (`--enforce-eager`) | torch profiler | Toggle pair: CPU launch gap vs graph replay |
| 3 | RTX 4090 | vLLM `0.33.0` | Same workload, CUDA graphs **on**, node-level trace | `nsys` | Graph replay at node level (`--cuda-graph-trace=node`) |
| 4 | RTX 4090 | vLLM `0.33.0` | Prefill + chunked mixed step | torch profiler | Prefill/copy vs decode balance |
| 5 | RTX 4090 | SGLang `0.5.23` | Decode-heavy batch, CUDA graphs **on** | torch profiler | Cross-engine comparison on the same GPU |
| 6 | H100 | vLLM `0.33.0` | Decode-heavy batch, CUDA graphs **on** | torch profiler | Faster GPU -> more visible CPU gap |
| 7 | H100 | vLLM `0.33.0` | Same workload, CUDA graphs **off** (`--enforce-eager`) | torch profiler | H100 eager vs graph toggle pair |
| 8 | H100 | vLLM `0.33.0` | Decode-heavy batch, CUDA graphs **on**, node-level | `nsys` | H100 node-level graph replay |
| 9 | H100 | SGLang `0.5.23` | Decode-heavy batch, CUDA graphs **on** | torch profiler | Optional cross-engine H100 trace |
| 10 | RTX 4090 or H100 | vLLM `0.33.0` | Async scheduling **off** vs **on** | torch profiler | Optional async-scheduling overlap pair |

### Profiler commands from the pinned documentation (all `[unverified]`)

Every command below is taken from the pinned engine and tool docs (`content/claims/tr3.yaml`) and has not been run by the course yet.

**1. vLLM `v0.33.0` with PyTorch Profiler (`--profiler-config`) `[unverified]`:**

```bash
# Start server with torch profiler configured (add --enforce-eager for the graph-off pair) [unverified]
uv run --project envs/vllm vllm serve <model> \
  --profiler-config '{"profiler":"torch","torch_profiler_dir":"./traces/vllm-torch","torch_profiler_with_stack":false}'

# In a second shell, trigger a short capture window after warm-up via vllm bench serve --profile [unverified]
# or POST /start_profile with delay_iterations and max_iterations, then /stop_profile [unverified]
curl -X POST http://127.0.0.1:8000/start_profile \
  -H 'Content-Type: application/json' \
  -d '{"delay_iterations": 5, "max_iterations": 5}'
# ... send a short burst of requests, then wait for flush ...
curl -X POST http://127.0.0.1:8000/stop_profile
```

vLLM writes `rank0.<id>.pt.trace.json.gz` under `torch_profiler_dir` (`vllm.profiling.trace-name`). Decompress if needed before exporting (`gunzip -k rank0.*.pt.trace.json.gz`).

**2. vLLM `v0.33.0` with Nsight Systems (`nsys` `2026.5.1`) `[unverified]`:**

```bash
# Launch server under nsys with CUDA profiler API gating and node-level graph tracing [unverified]
# If Step 0 needed the fallback, add: --sample=none --cpuctxsw=none [unverified]
nsys profile \
  --trace=cuda,nvtx,osrt \
  --cuda-graph-trace=node \
  --trace-fork-before-exec=true \
  --capture-range=cudaProfilerApi \
  --capture-range-end=stop \
  -o ./traces/vllm-nsys \
  uv run --project envs/vllm vllm serve <model> \
    --profiler-config '{"profiler":"cuda"}'

# Trigger the same /start_profile -> /stop_profile window, then export SQLite [unverified]
nsys export --type sqlite --output ./traces/vllm-nsys.sqlite ./traces/vllm-nsys.nsys-rep
```

**3. SGLang `v0.5.23` with PyTorch Profiler `[unverified]`:**

```bash
# Start SGLang server with SGLANG_TORCH_PROFILER_DIR set [unverified]
SGLANG_TORCH_PROFILER_DIR=./traces/sglang-torch \
  uv run --project envs/sglang python -m sglang.launch_server --model-path <model>

# Trigger a short profiled window via /start_profile (num_steps) [unverified]
curl -X POST http://127.0.0.1:30000/start_profile \
  -H 'Content-Type: application/json' \
  -d '{"num_steps": 5}'
```

---

## Step 2: export and check every trace on the pod `[estimated 2 minutes per trace]`

Record the pod's host name and user name in your local notes (never inside the repository) so you can pass them to `--forbid`:

```bash
hostname
whoami
```

Export each raw capture to `trace@1` with `--source owner` and full rule T1 metadata, then run `enginespace trace check` on the pod before copying it home:

```bash
# For a PyTorch profiler JSON capture [unverified]:
uv run --project envs/vllm enginespace trace export ./traces/rank0.pt.trace.json \
  --format torch \
  --source owner \
  --engine vllm \
  --engine-version 0.33.0 \
  --gpu "NVIDIA GeForce RTX 4090" \
  --captured-at "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
  --out ./traces/vllm-0.33.0-rtx4090-graphs-on.trace.json

# For an Nsight Systems SQLite export [unverified]:
uv run --project envs/vllm enginespace trace export ./traces/vllm-nsys.sqlite \
  --format nsys-sqlite \
  --source owner \
  --engine vllm \
  --engine-version 0.33.0 \
  --gpu "NVIDIA GeForce RTX 4090" \
  --captured-at "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
  --out ./traces/vllm-0.33.0-rtx4090-nsys-node.trace.json

# Check schema, rule T1 metadata, step windows, privacy sweep, and SHA-256 on the pod:
uv run --project envs/vllm enginespace trace check ./traces/vllm-0.33.0-rtx4090-graphs-on.trace.json \
  --forbid "$(hostname)" \
  --forbid "$(whoami)"
```

Do not bring a trace home if `enginespace trace check` exits non-zero. If it reports missing step windows, inspect the step mark regex (`--step-name`) and re-export; if it reports a privacy leak, fix the scrubber in the exporter rather than hand-editing the JSON.

---

## Step 3: what to bring home, and stop the pod `[estimated 5 minutes]`

Bring home **only**:

1. The checked `.trace.json` (or `.trace.json.gz`) files that passed `enginespace trace check` (not the raw `.nsys-rep`, `.sqlite`, or unredacted `.pt.trace.json` dumps).
2. Your own local notes (outside the repository): each pod's GPU name and driver version, whether `nsys` worked or which fallback was used, wall times, the pod's `hostname` and `whoami` (for `--forbid` below), and any flag or event-name differences observed at the pin.

Verify the downloaded files' SHA-256 hashes match the hashes `enginespace trace check` printed on the pod, then stop or terminate the pod.

---

## Step 4: take the traces in on your computer `[estimated 2 minutes per trace]`

From the repository root, on a branch of your own (never on `main`):

```bash
bun scripts/traces-intake.ts --dry <trace.json> \
  --name vllm-0.33.0-rtx4090-graphs-on.trace.json \
  --forbid <pod-hostname> \
  --forbid <pod-username>

bun scripts/traces-intake.ts <trace.json> \
  --name vllm-0.33.0-rtx4090-graphs-on.trace.json \
  --forbid <pod-hostname> \
  --forbid <pod-username>
```

`traces-intake.ts` sweeps every key and string for personal data, validates `trace@1` and rule T1 metadata, refuses any trace marked synthetic, runs the site's `traceChecks` (`structure`, `T2`–`T5`, each checking at least one item) and `T7` (exact window partition to the ns), copies the file byte-for-byte into `public/traces/`, and appends its entry to `public/traces/manifest.json`. Commit the trace files and `public/traces/manifest.json` together on a branch and open a pull request. Do not add a licence header (O-3 is open).
