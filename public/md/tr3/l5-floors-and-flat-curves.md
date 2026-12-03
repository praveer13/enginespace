# Floors and flat curves: a step cannot beat its bytes

_Profile a real engine · lesson `tr3.l5` · review · about 12 minutes [estimated]_

Builds on kernelspace: `ks:T4.L3`, `ks:T5.L3`.

Knowledge components: `tr3.step-floor`, `tr3.flat-curve`.

Before you trust a step time in a trace—or celebrate an optimization—compute the physics floor (kernelspace T4.L3). A decode step (kernelspace T5.L3) must read every weight matrix from GPU memory once per forward, plus the KV cache of every active token. Dividing those bytes by the GPU's datasheet memory bandwidth gives a hard lower bound: no real step can beat its bytes.

Qwen3-0.6B has `28` layers **28** [measured], hidden size `1,024` **1024** [measured], intermediate size `3,072` **3072** [measured], `16` query heads **16** [measured] and `8` key-value heads **8** [measured] of dimension `128` **128** [measured], vocabulary `151,936` **151936** [measured] with tied embeddings **true** [measured], stored in `bfloat16` **bfloat16** [measured]. Together its weight matrices hold `595,984,384` parameters—`1,191,968,768` bytes at two bytes each [derived]. An `RTX 4090` has `1,008` GB/s of memory bandwidth **1008 GB/s** [measured].

> **Predict `tr3.l5.p1`.** What is the least time (in ms) a batch-one decode step of `Qwen3-0.6B` can take on an `RTX 4090`, reading its weight matrices (1,191,968,768 bytes) at 1,008 GB/s [derived]?
>
> The learner commits to a number in `ms`, graded within a relative tolerance of `0.02` [estimated] before the reveal. Ask them to commit to an answer and say why before you discuss it.

## Deriving the byte floor

Every number in that floor comes from the model configuration and the hardware datasheet:

- **Tied embedding and output table:** `151,936 × 1,024 = 155,582,464` parameters [derived].
- **Per decoder layer:** four attention projections (`q` and `o` at `16 × 128 = 2,048`, `k` and `v` at `8 × 128 = 1,024`, giving `1,024 × (2,048 + 1,024 + 1,024 + 2,048) = 6,291,456`) plus three MLP projections (`gate`, `up`, `down` = `3 × 1,024 × 3,072 = 9,437,184`), totaling `15,728,640` parameters per layer and `440,401,920` across `28` layers [derived].
- **Total weight bytes:** `595,984,384 × 2 = 1,191,968,768` bytes [derived] (RMSNorm weights add less than `0.1%` [derived]).
- **Weight floor on RTX 4090:** `1,191,968,768 ÷ (1,008 × 10^9) ≈ 1.18 ms` [derived].
- **KV cache read per token of context:** `28` layers × `2` tensors (K and V) × `8` KV heads × `128` values × `2` bytes = `114,688` bytes per token [derived].

Note that the Hub's checkpoint file size (`1,503,300,328` bytes [unverified]) **1503300328** [unverified] is `311,331,560` bytes larger than the weight matrices above [derived]—close to one extra copy of the embedding table (`311,164,928` bytes [derived]). Because the course has not opened the checkpoint file to inspect why, the byte floor uses the matrix sum from `config.json`, not the raw file size.

## The `"300 µs"` question and flat curves

For a small model whose weight floor is `1.18 ms` [derived], a host step of a few hundred microseconds is a large fraction of TPOT. Folklore often cites "GPU idle `300 µs` between steps" [unverified], but no primary source backs that figure. In this module, the captured host gap for your own GPU stays `—` (not measured yet: recorded by the profiling lab with graphs and async scheduling toggled on and off), so your own measurement replaces the folklore.

When you sweep prompt length or small batch sizes and step latency stays nearly flat across a wide range, that flat curve is the signature of **launch overhead** (or fixed per-step host/small-kernel overhead), not compute or memory bandwidth. Even with CUDA graphs enabled, small helper kernels around the forward still execute on every step. In vLLM's Model Runner V2 at `v0.33.0`, for example:

- `_temperature_kernel` returns early without loading logits when a request's temperature is `0` or `1` **returns before loading** [measured].
- `_gumbel_sample_kernel` launches `(num_tokens, num_blocks)` programs over `1,024`-entry vocabulary blocks **(num_tokens, num_blocks)** [measured], storing one local winner per block for a later reduction **one winner per block** [measured].
- `_compute_slot_mappings_kernel` launches `(num_groups, num_reqs + 1)` programs **(num_groups, num_reqs + 1)** [measured], using the extra last program to pad unused slots with `-1` for CUDA graphs **last program pads** [measured].
- `_prepare_pos_seq_lens_kernel` uses an extra program to pad unused sequence lengths with `0` for full CUDA graphs **extra program pads** [measured], and `_prepare_prefill_inputs_kernel` returns immediately for requests that have finished prefill **not prefill: return** [measured].

Each of those claims says only what one program covers in source, never what it costs in microseconds—the course has not timed them. If a profile with graphs on shows no CPU gaps and your step still sits far above its byte floor, the time is inside the kernels themselves.

> **Floors never shrink for a fast profiler.** A step cannot beat its weight-plus-KV byte floor. If a reported TPOT is shorter than `(weight bytes + KV bytes) / memory bandwidth`, check the step boundaries, dtype or batch count before trusting the trace.

**Go deeper:** For analyzing a single GPU kernel's achieved bandwidth and compute utilization with Nsight Compute (the subject of Kernels KN1), see the section [Use Nsight Compute to Analyze a Single Kernel](https://github.com/mlc-ai/modern-gpu-programming-for-mlsys/blob/3a24144defa6da03d4ab8a1dfcf513b18007d15f/appendix/benchmarking_gpu_kernels.md) in the MLC measuring appendix.

## Exit check

Two fresh numeric questions on decode byte floors and one on reading a flat latency curve.

> **Test.** Items from the generator family `tr3.floor`, level `1`, `2` per attempt, drawn on fresh seeds in the lesson. Ask the learner to answer before you discuss one.

> **Test.** Items from the generator family `tr3.flat-curve`, level `1`, `1` per attempt, drawn on fresh seeds in the lesson. Ask the learner to answer before you discuss one.

## Claims cited

- `hw.rtx4090.mem-bw`: NVIDIA's Ada whitepaper lists a memory bandwidth of 1,008 GB/s for the RTX 4090 (384 bits at 21 Gbps). It is a peak rate, not a measured one. Value 1008 GB/s [measured], checked 2026-11-09 (source: NVIDIA Ada GPU Architecture whitepaper, V2.02, Appendix A, Table 2, RTX 4090 column <https://images.nvidia.com/aem-dam/Solutions/Data-Center/l4/nvidia-ada-gpu-architecture-whitepaper-V2.02.pdf>, read 2026-11-09).
- `qwen3.config.head-dim`: Qwen3-0.6B's head size is 128, set in the configuration and not worked out from the hidden size. Value 128 [measured], checked 2026-11-20 (source: Qwen/Qwen3-0.6B at c1899de2, config.json, head_dim <https://huggingface.co/Qwen/Qwen3-0.6B/resolve/c1899de289a04d12100db370d81485cdf75e47ca/config.json#L9>, read 2026-11-20).
- `qwen3.config.heads`: Qwen3-0.6B has 16 attention heads. Value 16 [measured], checked 2026-11-20 (source: Qwen/Qwen3-0.6B at c1899de2, config.json, num_attention_heads <https://huggingface.co/Qwen/Qwen3-0.6B/resolve/c1899de289a04d12100db370d81485cdf75e47ca/config.json#L17>, read 2026-11-20).
- `qwen3.config.hidden-size`: Qwen3-0.6B's hidden size is 1024. It is not the number of heads times the head size. Value 1024 [measured], checked 2026-11-20 (source: Qwen/Qwen3-0.6B at c1899de2, config.json, hidden_size <https://huggingface.co/Qwen/Qwen3-0.6B/resolve/c1899de289a04d12100db370d81485cdf75e47ca/config.json#L11>, read 2026-11-20).
- `qwen3.config.intermediate-size`: Qwen3-0.6B's MLP has an intermediate size of 3072. Value 3072 [measured], checked 2026-11-20 (source: Qwen/Qwen3-0.6B at c1899de2, config.json, intermediate_size <https://huggingface.co/Qwen/Qwen3-0.6B/resolve/c1899de289a04d12100db370d81485cdf75e47ca/config.json#L13>, read 2026-11-20).
- `qwen3.config.kv-heads`: Qwen3-0.6B has 8 key and value heads, so two query heads share each one. Value 8 [measured], checked 2026-11-20 (source: Qwen/Qwen3-0.6B at c1899de2, config.json, num_key_value_heads <https://huggingface.co/Qwen/Qwen3-0.6B/resolve/c1899de289a04d12100db370d81485cdf75e47ca/config.json#L19>, read 2026-11-20).
- `qwen3.config.layers`: Qwen3-0.6B has 28 decoder layers. Value 28 [measured], checked 2026-11-20 (source: Qwen/Qwen3-0.6B at c1899de2, config.json, num_hidden_layers <https://huggingface.co/Qwen/Qwen3-0.6B/resolve/c1899de289a04d12100db370d81485cdf75e47ca/config.json#L18>, read 2026-11-20).
- `qwen3.config.stored-dtype`: The configuration names bfloat16 as the dtype the model was saved in. The lab runs the forward in float32, so it converts what it loads. Value bfloat16 [measured], checked 2026-11-20 (source: Qwen/Qwen3-0.6B at c1899de2, config.json, torch_dtype <https://huggingface.co/Qwen/Qwen3-0.6B/resolve/c1899de289a04d12100db370d81485cdf75e47ca/config.json#L25>, read 2026-11-20).
- `qwen3.config.tied-embeddings`: Qwen3-0.6B ties its output projection to its embedding table, so its checkpoint holds one table for both. Value true [measured], checked 2026-11-20 (source: Qwen/Qwen3-0.6B at c1899de2, config.json, tie_word_embeddings <https://huggingface.co/Qwen/Qwen3-0.6B/resolve/c1899de289a04d12100db370d81485cdf75e47ca/config.json#L24>, read 2026-11-20).
- `qwen3.config.vocab-size`: Qwen3-0.6B's vocabulary has 151936 entries. Value 151936 [measured], checked 2026-11-20 (source: Qwen/Qwen3-0.6B at c1899de2, config.json, vocab_size <https://huggingface.co/Qwen/Qwen3-0.6B/resolve/c1899de289a04d12100db370d81485cdf75e47ca/config.json#L29>, read 2026-11-20).
- `qwen3.weights.bytes`: The hub lists model.safetensors at that revision as 1503300328 bytes. The course has not fetched the file, so the size is unverified until the file has been downloaded and measured. Value 1503300328 [unverified], checked 2026-11-20 (source: Hugging Face, Qwen/Qwen3-0.6B at c1899de2, file sizes (JSON API) <https://huggingface.co/api/models/Qwen/Qwen3-0.6B/revision/c1899de289a04d12100db370d81485cdf75e47ca?blobs=true>, read 2026-11-20).
- `vllm.mrv2.gumbel-sample-grid`: _gumbel_sample_kernel is launched with one program for each token and each block of 1,024 vocabulary entries. Value (num_tokens, num_blocks) [measured], checked 2026-11-23 (source: vLLM 4ba787ec (v0.33.0), vllm/v1/worker/gpu/sample/gumbel.py <https://github.com/vllm-project/vllm/blob/4ba787ec9959e566d3b587a796dff07673324da5/vllm/v1/worker/gpu/sample/gumbel.py#L384-L390>, read 2026-11-23).
- `vllm.mrv2.gumbel-sample-local`: One program of _gumbel_sample_kernel stores the winning token id and its value for its own block of one token, and a later step takes the best of the blocks. Value one winner per block [measured], checked 2026-11-23 (source: vLLM 4ba787ec (v0.33.0), vllm/v1/worker/gpu/sample/gumbel.py <https://github.com/vllm-project/vllm/blob/4ba787ec9959e566d3b587a796dff07673324da5/vllm/v1/worker/gpu/sample/gumbel.py#L339-L341>, read 2026-11-23).
- `vllm.mrv2.pos-seq-lens-pad`: The extra program of _prepare_pos_seq_lens_kernel pads the unused sequence lengths with 0, which full CUDA graphs need. Value extra program pads [measured], checked 2026-11-23 (source: vLLM 4ba787ec (v0.33.0), vllm/v1/worker/gpu/input_batch.py <https://github.com/vllm-project/vllm/blob/4ba787ec9959e566d3b587a796dff07673324da5/vllm/v1/worker/gpu/input_batch.py#L368-L369>, read 2026-11-23).
- `vllm.mrv2.prepare-prefill-skip`: A program of _prepare_prefill_inputs_kernel returns at once when its request has already computed its whole prefill. Value not prefill: return [measured], checked 2026-11-23 (source: vLLM 4ba787ec (v0.33.0), vllm/v1/worker/gpu/input_batch.py <https://github.com/vllm-project/vllm/blob/4ba787ec9959e566d3b587a796dff07673324da5/vllm/v1/worker/gpu/input_batch.py#L298-L300>, read 2026-11-23).
- `vllm.mrv2.slot-mapping-grid`: _compute_slot_mappings_kernel is launched with one program for each KV cache group and each request, plus one more request-axis program per group. Value (num_groups, num_reqs + 1) [measured], checked 2026-11-23 (source: vLLM 4ba787ec (v0.33.0), vllm/v1/worker/gpu/block_table.py <https://github.com/vllm-project/vllm/blob/4ba787ec9959e566d3b587a796dff07673324da5/vllm/v1/worker/gpu/block_table.py#L242>, read 2026-11-23).
- `vllm.mrv2.slot-mapping-pad`: The extra last program of _compute_slot_mappings_kernel fills the slots after the real tokens with -1, which CUDA graphs need. Value last program pads [measured], checked 2026-11-23 (source: vLLM 4ba787ec (v0.33.0), vllm/v1/worker/gpu/block_table.py <https://github.com/vllm-project/vllm/blob/4ba787ec9959e566d3b587a796dff07673324da5/vllm/v1/worker/gpu/block_table.py#L357-L358>, read 2026-11-23).
- `vllm.mrv2.temperature-early-return`: A program of _temperature_kernel returns before it loads any logits when its request's temperature is 0 or 1, so for those requests the launch does almost nothing. Value returns before loading [measured], checked 2026-11-23 (source: vLLM 4ba787ec (v0.33.0), vllm/v1/worker/gpu/sample/gumbel.py <https://github.com/vllm-project/vllm/blob/4ba787ec9959e566d3b587a796dff07673324da5/vllm/v1/worker/gpu/sample/gumbel.py#L33-L35>, read 2026-11-23).
