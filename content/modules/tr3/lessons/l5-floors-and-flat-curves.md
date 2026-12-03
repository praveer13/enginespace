---
id: tr3.l5
module: tr3
title: "Floors and flat curves: a step cannot beat its bytes"
status: review
minutes: 12
lanes: [B]
kcs: [tr3.step-floor, tr3.flat-curve]
builds_on: [ks:T4.L3, ks:T5.L3]
---

Before you trust a step time in a trace—or celebrate an optimization—compute the physics floor ({{ks:T4.L3}}). A decode step ({{ks:T5.L3}}) must read every weight matrix from GPU memory once per forward, plus the KV cache of every active token. Dividing those bytes by the GPU's datasheet memory bandwidth gives a hard lower bound: no real step can beat its bytes.

Qwen3-0.6B has `28` layers {{claim:qwen3.config.layers}}, hidden size `1,024` {{claim:qwen3.config.hidden-size}}, intermediate size `3,072` {{claim:qwen3.config.intermediate-size}}, `16` query heads {{claim:qwen3.config.heads}} and `8` key-value heads {{claim:qwen3.config.kv-heads}} of dimension `128` {{claim:qwen3.config.head-dim}}, vocabulary `151,936` {{claim:qwen3.config.vocab-size}} with tied embeddings {{claim:qwen3.config.tied-embeddings}}, stored in `bfloat16` {{claim:qwen3.config.stored-dtype}}. Together its weight matrices hold `595,984,384` parameters—`1,191,968,768` bytes at two bytes each [derived]. An `RTX 4090` has `1,008` GB/s of memory bandwidth {{claim:hw.rtx4090.mem-bw}}.

:::predict
id: tr3.l5.p1
reveal: at-commit
kcs: [tr3.step-floor]
prompt: "What is the least time (in ms) a batch-one decode step of `Qwen3-0.6B` can take on an `RTX 4090`, reading its weight matrices (1,191,968,768 bytes) at 1,008 GB/s [derived]?"
answer:
  kind: numeric
  unit: "ms"
  rel_tol: 0.02
:::

## Deriving the byte floor

Every number in that floor comes from the model configuration and the hardware datasheet:

- **Tied embedding and output table:** `151,936 × 1,024 = 155,582,464` parameters [derived].
- **Per decoder layer:** four attention projections (`q` and `o` at `16 × 128 = 2,048`, `k` and `v` at `8 × 128 = 1,024`, giving `1,024 × (2,048 + 1,024 + 1,024 + 2,048) = 6,291,456`) plus three MLP projections (`gate`, `up`, `down` = `3 × 1,024 × 3,072 = 9,437,184`), totaling `15,728,640` parameters per layer and `440,401,920` across `28` layers [derived].
- **Total weight bytes:** `595,984,384 × 2 = 1,191,968,768` bytes [derived] (RMSNorm weights add less than `0.1%` [derived]).
- **Weight floor on RTX 4090:** `1,191,968,768 ÷ (1,008 × 10^9) ≈ 1.18 ms` [derived].
- **KV cache read per token of context:** `28` layers × `2` tensors (K and V) × `8` KV heads × `128` values × `2` bytes = `114,688` bytes per token [derived].

Note that the Hub's checkpoint file size (`1,503,300,328` bytes [unverified]) {{claim:qwen3.weights.bytes}} is `311,331,560` bytes larger than the weight matrices above [derived]—close to one extra copy of the embedding table (`311,164,928` bytes [derived]). Because the course has not opened the checkpoint file to inspect why, the byte floor uses the matrix sum from `config.json`, not the raw file size.

## The `"300 µs"` question and flat curves

For a small model whose weight floor is `1.18 ms` [derived], a host step of a few hundred microseconds is a large fraction of TPOT. Folklore often cites "GPU idle `300 µs` between steps" [unverified], but no primary source backs that figure. In this module, the captured host gap for your own GPU stays `—` (not measured yet: recorded by the profiling lab with graphs and async scheduling toggled on and off), so your own measurement replaces the folklore.

When you sweep prompt length or small batch sizes and step latency stays nearly flat across a wide range, that flat curve is the signature of **launch overhead** (or fixed per-step host/small-kernel overhead), not compute or memory bandwidth. Even with CUDA graphs enabled, small helper kernels around the forward still execute on every step. In vLLM's Model Runner V2 at `v0.33.0`, for example:

- `_temperature_kernel` returns early without loading logits when a request's temperature is `0` or `1` {{claim:vllm.mrv2.temperature-early-return}}.
- `_gumbel_sample_kernel` launches `(num_tokens, num_blocks)` programs over `1,024`-entry vocabulary blocks {{claim:vllm.mrv2.gumbel-sample-grid}}, storing one local winner per block for a later reduction {{claim:vllm.mrv2.gumbel-sample-local}}.
- `_compute_slot_mappings_kernel` launches `(num_groups, num_reqs + 1)` programs {{claim:vllm.mrv2.slot-mapping-grid}}, using the extra last program to pad unused slots with `-1` for CUDA graphs {{claim:vllm.mrv2.slot-mapping-pad}}.
- `_prepare_pos_seq_lens_kernel` uses an extra program to pad unused sequence lengths with `0` for full CUDA graphs {{claim:vllm.mrv2.pos-seq-lens-pad}}, and `_prepare_prefill_inputs_kernel` returns immediately for requests that have finished prefill {{claim:vllm.mrv2.prepare-prefill-skip}}.

Each of those claims says only what one program covers in source, never what it costs in microseconds—the course has not timed them. If a profile with graphs on shows no CPU gaps and your step still sits far above its byte floor, the time is inside the kernels themselves.

:::card
kind: warning
title: Floors never shrink for a fast profiler
body: A step cannot beat its weight-plus-KV byte floor. If a reported TPOT is shorter than `(weight bytes + KV bytes) / memory bandwidth`, check the step boundaries, dtype or batch count before trusting the trace.
:::

**Go deeper:** For analyzing a single GPU kernel's achieved bandwidth and compute utilization with Nsight Compute (the subject of Kernels KN1), see the section [Use Nsight Compute to Analyze a Single Kernel](https://github.com/mlc-ai/modern-gpu-programming-for-mlsys/blob/3a24144defa6da03d4ab8a1dfcf513b18007d15f/appendix/benchmarking_gpu_kernels.md) in the MLC measuring appendix.

## Exit check

Two fresh numeric questions on decode byte floors and one on reading a flat latency curve.

:::item
family: tr3.floor
level: 1
count: 2
:::

:::item
family: tr3.flat-curve
level: 1
count: 1
:::
