# TR3 Module-End Technical Check (W2b-T114)

**Verdict:** **READY** (0 `broken`, 3 `rough`, 3 `nit`)

## Summary

All 90 claims in `content/claims/tr3.yaml`, all six TR3 lessons (`content/modules/tr3/lessons/l1-*.md` through `l6-*.md`), `content/modules/tr3/module.md`, `content/cards/trace-room-trace.md`, the TR3 commit predictions (`packages/play/predictions/commit-tr3.ts`), the worked-number demos (`tests/content/tr3-demos.ts`), the seven TR3 item families (`packages/play/items/families/tr3/*.ts`), and the `gap-hunt` rule tables (`packages/sim/trace/`, `packages/play/gap-hunt/`) were audited.

No `broken` technical defects were found: every claim quote verifies against its pinned upstream source, every synthetic trace figure and arithmetic derivation matches the simulator and model config, and every negative/honesty statement holds. Three `rough` prose/copy issues (one incorrect distractor rationale, one garbled/inaccurate practice rule string, and one stale card sentence) and three `nit` items are listed below for polish.

---

## Automated Verification Results

- `bun scripts/claims/requote.ts content/claims/tr3.yaml`: **79 verified, 0 moved, 0 missing, 0 unreadable, 11 skipped** (the 11 skipped claims are `nsys.*` entries pointing to the single-page archived Nsight Systems 2026.5 User Guide, which `requote.ts` skips without `--pages`).
- `bun scripts/claims/requote.ts --pages content/claims/tr3.yaml`: **90 of 90 verified** (all 79 file-at-pin claims plus all 11 `nsys.*` archived User Guide page-text claims).
- `bun scripts/verify.ts claims`: passed (7 modules, 38 lessons, 1,068 claims).
- `bun scripts/verify.ts numbers`: passed (7 modules, 38 lessons, 1,068 claims).
- `bun test tests/content/tr3-module.test.ts tests/content/tr3-sources.test.ts`: **61 pass, 0 fail**.
- `bun test tests/play/items-tr3-*.test.ts tests/play/gap-hunt*.test.ts tests/play/predictions.test.ts tests/sim/trace*.test.ts`: **604 pass, 0 fail**.

---

## Audit Coverage

### 1. Synthetic trace numbers, predictions, and worked examples
- **L1 (`content/modules/tr3/lessons/l1-a-trace-is-evidence.md`):** Step 5 of `specimenTrace(7)` (`src/trace/specimen.ts`) runs from `39,581,000 ns` to `43,177,000 ns` (`3,596,000 ns` / `3.596 ms`). All four launch-table rows (correlation IDs `131`–`134`: `rms_norm`, `qkv_proj`, `rope`, `attention`), call start/end timestamps, kernel start timestamps, and wait-after-return values (`1,944,254`, `1,880,996`, `1,886,752`, `1,866,275 ns`) match `specimenTrace(7)` and `tests/content/tr3-demos.ts` to the nanosecond. `tr3.l1.p1` (`55 − 26 = 29 µs`) matches `packages/play/predictions/commit-tr3.ts`.
- **L2 (`content/modules/tr3/lessons/l2-capturing-vllm-at-v0-33-0.md`):** `tr3.l2.p1` (`delay_iterations=4`, `max_iterations=6`, warm-up `0` → `6` steps, `rel_tol: 0`) matches `commit-tr3.ts` and vLLM's `wrapper.py` claims.
- **L3 (`content/modules/tr3/lessons/l3-nsys-and-cuda-graphs.md`):** `tr3.l3.p1` (`28 × 8 = 224` kernels, `rel_tol: 0`) matches `commit-tr3.ts`.
- **L4 (`content/modules/tr3/lessons/l4-attribution.md`):** Partition identity (`step time = GPU-busy + CPU gap + both idle`, overlap excluded) matches `packages/sim/trace/attribute.ts`. Both three-part gap worked examples (`65 = 55 + 4 + 6 µs`; `12 = 0 + 0 + 12 µs`) and `tr3.l4.p1` (`65 − 40 = 25 µs`, `rel_tol: 0`) are exact.
- **L5 (`content/modules/tr3/lessons/l5-floors-and-flat-curves.md`):** Qwen3-0.6B arithmetic independently verified against `content/claims/tr0.yaml` and `content/claims/hardware/ada.yaml`:
  - Tied embedding table: `151,936 × 1,024 = 155,582,464` params.
  - Per-layer attention (`q, k, v, o`): `1,024 × (2,048 + 1,024 + 1,024 + 2,048) = 6,291,456` params; MLP (`gate, up, down`): `3 × 1,024 × 3,072 = 9,437,184` params; per layer `15,728,640` params; 28 layers `440,401,920` params.
  - Total weight matrices: `595,984,384` params × 2 B (`bfloat16`) = `1,191,968,768 B` (RMSNorm weights `65,536` params ≈ `0.011% < 0.1%`).
  - Weight floor on RTX 4090 (`1,008 GB/s`): `1,191,968,768 / (1,008 × 10^9) = 1.1825 ms ≈ 1.18 ms`; `tr3.l5.p1` (`rel_tol: 0.02`) matches `commit-tr3.ts`.
  - KV cache per token: `28 × 2 × 8 × 128 × 2 = 114,688 B`.
  - Checkpoint size difference: `1,503,300,328 − 1,191,968,768 = 311,331,560 B` vs one extra embedding table `311,164,928 B`.
  - All seven `vllm.mrv2.*` claims accurately state source-level grid/early-return/padding behavior without claiming microsecond timings.
- **L6 (`content/modules/tr3/lessons/l6-sglang-profiler-and-step-labels.md`):** SGLang `start_step`/`num_steps`, auto-stop, rank trace naming, and `step[EXTEND|DECODE|MIXED ...]` examples match `content/claims/tr3.yaml`; `tr3.l6.p1` (`64` sequences, `rel_tol: 0`) matches `commit-tr3.ts`.

### 2. Negative and honesty statements
- **No real vLLM trace opened:** Consistently stated across `content/modules/tr3/module.md`, `l1-a-trace-is-evidence.md`, `l4-attribution.md`, `content/cards/trace-room-trace.md`, and `content/claims/tr3.yaml` (`vllm.profiling.trace-event-names` tagged `unverified`).
- **`Queue Dur` / `cuda_kern_exec_trace` omitted:** Confirmed absent from all TR3 lessons, claims, items, and game copy (documented as not found in the Nsight Systems 2026.5 User Guide in `content/claims/tr3.yaml`).
- **Unverified commands and figures:** Example `vllm serve` (L2) and `nsys profile` (L3) commands, the 10-minute flush time (L2), the checkpoint file size (L5), and the `"300 µs"` idle-gap folklore (L5) are explicitly tagged `[unverified]`.
- **GPU lab status:** `module.md` and L4 accurately state that the GPU profiling lab is not published yet and real-hardware breakdowns remain `—`.

### 3. Item families and `gap-hunt` rule tables
- Audited all 7 TR3 item families (`capture-window.ts`, `flat-curve.ts`, `floor.ts`, `gap-cause.ts`, `inside-a-graph.ts`, `launch-and-kernel.ts`, `provider-preflight.ts`, `which-category.ts`, plus `kit.ts`): keys, tolerances (`EXACT` for integer counts/µs, `ARITHMETIC` for `tr3.floor`), diagnosis rules, and distractors are sound except for the `rough`/`nit` items below.
- Audited `packages/sim/trace/` (`attribute.ts`, `hunt-gap.ts`, `hunt.ts`, `hunt-gen.ts`, `synth.ts`) and `packages/play/gap-hunt/` (`bands.ts`, `copy.ts`, `debrief.ts`, `engine.ts`, `levels.ts`, `score.ts`, `session.ts`, `view.ts`): scoring (`PASS_PERCENT = 95`, `huntPass`, `judge`), band predicates, and `findCause` tie-breaking are consistent except for the `copy.ts` practice-rule bug below.

---

## Findings

### Broken
None.

### Rough

1. **Contradictory distractor rationale for `CPU gap` when the stretch is `Both idle`**
   - **Location:** `packages/play/items/families/tr3/which-category.ts` lines 177–179
   - **Quoted text:**
     ```ts
     const why =
       category === 'cpu-gap'
         ? rich(WORDS[category].term, ' needs the GPU idle, and here it is not: what runs, or does not run, on it settles the category before the main thread does.')
     ```
   - **Issue:** In the `stretch` variant, when the correct category is `both-idle`, the GPU **is** idle. Selecting the `CPU gap` distractor shows `"CPU gap needs the GPU idle, and here it is not..."`, which directly contradicts the scene (the reason it is `Both idle` rather than `CPU gap` is that the main thread is also idle). (Similarly, line 181 says `"Both idle needs the main thread idle as well, and the stretch does not fit that"`, which is imprecise when `right` is `kernel` or `copy` and the main thread happens to be idle.)

2. **Garbled and inaccurate `attribute` practice-rule copy in `gap-hunt`**
   - **Location:** `packages/play/gap-hunt/copy.ts` line 49
   - **Quoted text:**
     ```ts
     const practiceAttribute = (gapWord: string): string => `Passes in practice when at least ${PASS_PERCENT}% of the step's ns are in the right category and the cause is right. The ${categoriesLine(gapWord)} that the GPU runs arrive marked.`
     ```
   - **Issue:** Interpolating `categoriesLine(gapWord)` renders `"The kernel, copy-only, CPU gap or both idle that the GPU runs arrive marked."` This is both ungrammatical and inconsistent with `presetMarks` in `packages/play/gap-hunt/engine.ts` lines 140–145, which pre-marks only `kernel` spans (`marks.filter((m) => m.category === 'kernel')`) on practice `attribute`.

3. **Stale statement on the embedded notional-machine card**
   - **Location:** `content/cards/trace-room-trace.md` line 15
   - **Quoted text:**
     > Naming a gap's cause from the launch queue belongs to a later version of that game (GAMES.md §6).
   - **Issue:** This card is embedded on `content/modules/tr3/module.md` (lines 68–71). Naming a gap's cause from the launch queue is already implemented (`packages/sim/trace/hunt-gap.ts`), taught in `l4-attribution.md`, and graded in `gap-hunt`'s `gap` and `attribute` levels.

### Nit

1. **Worked-solution wording in `tr3.flat-curve` (`factor` variant) when all rows are flat**
   - **Location:** `packages/play/items/families/tr3/flat-curve.ts` line 174
   - **Quoted text:**
     ```ts
     { text: rich('Row ', num(flatUntil + 1, { tag: 'derived' }), ' of ', num(n, { tag: 'synthetic' }), ' is the last that stays within the first row\'s latency; the next row is not flat.') },
     ```
   - **Issue:** When `drawScene` draws `last === rows - 1` (line 113), `flatUntil + 1 === n` and every row is flat, so `"; the next row is not flat."` refers to a row that does not exist.

2. **Provenance tag mismatch in `tr3.floor` (`kv-part` worked solution) for made-up models**
   - **Location:** `packages/play/items/families/tr3/floor.ts` line 193
   - **Quoted text:**
     ```ts
     { text: rich('The KV cache holds ', num(scene.kvPerToken, { unit: 'bytes', tag: 'derived' }), ...) }
     ```
   - **Issue:** `givensOf` (line 160) tags `scene.kvPerToken` as `'derived'` for `qwen3-0.6b` and `'synthetic'` for `'made-up'`, whereas `stepsOf` line 193 hardcodes `'derived'` for both.

3. **Trailing `cudaMemcpyAsync` (DtoH) omitted in L1 step-5 description**
   - **Location:** `content/modules/tr3/lessons/l1-a-trace-is-evidence.md` line 28
   - **Quoted text:**
     > Inside `launch`, the CUDA API lane records one `cudaMemcpyAsync` call (correlation id `130`) and then one `cudaLaunchKernel` call per kernel.
   - **Issue:** In `specimenTrace(7)` step 5 (`packages/sim/trace/synth.ts` lines 254–256), `launch` also records a trailing `cudaMemcpyAsync` (correlation id `155`) for `memcpy DtoH` after the 24 `cudaLaunchKernel` calls.

---

## Not checked

- **Live GPU execution / real engine captures:** No `vllm serve`, `nsys profile`, or SGLang profiling commands were executed on a GPU; real trace event names (`vllm.profiling.trace-event-names`) and flush duration (`vllm.profiling.flush-time`) remain `[unverified]` as documented.
- **External "Go deeper" hyperlinks:** The MLC measuring appendix links in `l2-capturing-vllm-at-v0-33-0.md` (line 83) and `l5-floors-and-flat-curves.md` (line 58) were not fetched to verify section headings.
- **Nsight Systems 2026.5 vs 2026.5.1 package guide:** Claims were verified against the archived 2026.5 User Guide page text via `requote.ts --pages`; any delta in the 2026.5.1 packaged guide was not inspected (already noted in `content/claims/tr3.yaml`).
- **Browser rendering / UI interaction:** Svelte components, trace canvas rendering, and Playwright browser checks were outside this technical-audit scope.

---

## Closing lines (W2b-T116)

### W2b-T114 (technical check)
- **Rough 1 (`which-category.ts` `CPU gap` / `Both idle` distractor rationale):** Fixed in `packages/play/items/families/tr3/which-category.ts` with regression test in `tests/play/items-tr3-which-category.test.ts`.
- **Rough 2 (`gap-hunt/copy.ts` `practiceAttribute` wording):** Fixed in `packages/play/gap-hunt/copy.ts` (`"The kernels that the GPU runs arrive marked."`) with regression test in `tests/play/gap-hunt-copy.test.ts`.
- **Rough 3 (`content/cards/trace-room-trace.md` stale sentence):** Fixed in `content/cards/trace-room-trace.md`.
- **Nit 1 (`flat-curve.ts` all-rows-flat wording):** Fixed in `packages/play/items/families/tr3/flat-curve.ts`.
- **Nit 2 (`floor.ts` provenance tag for made-up models):** Fixed in `packages/play/items/families/tr3/floor.ts`.
- **Nit 3 (`l1-a-trace-is-evidence.md` trailing DtoH `cudaMemcpyAsync` corr `155`):** Fixed in `content/modules/tr3/lessons/l1-a-trace-is-evidence.md`.

### W2b-T113 (learner browser check — 0 broken, 4 rough, 2 nit)
- **Rough 1 (L6 `/play/gap-hunt` link & level/mode wording):** Fixed in `content/modules/tr3/lessons/l6-sglang-profiler-and-step-labels.md` (clickable `[Trace attribution](/play/gap-hunt)` + `Every nanosecond` (`attribute`)).
- **Rough 2 (nested scroll inside embedded `gap-hunt`):** Left for `W2b-T120` / `W2b-T123` (shared game kit frame/dock layout; requires kit lock).
- **Rough 3 (mobile secondary `size="sm"` 32px buttons & `/m/tr3` `Review` link):** Left for `W2b-T120` / `W2b-T123` (shared `Button size="sm"` and module header design, matching `W2b-T90`).
- **Rough 4 (`"pinned"` wording in `/m/tr3` Prove row):** Fixed in `content/modules/tr3/module.md`.
- **Nit 1 & Nit 2 (backticks in L2 title; inner horizontal scroll wrappers on L3 tables):** Left as non-blocking nits (`W2b-T117` / `W2b-T124`).
