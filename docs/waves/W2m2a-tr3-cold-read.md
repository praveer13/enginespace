# TR3 Cold-Reader Audit (`W2b-T115`)

- **Target:** Module TR3 (`content/modules/tr3/module.md` and `content/modules/tr3/lessons/l1-*.md` through `l6-*.md`) at commit `7b7ca53e`
- **Prerequisite baseline:** TR2 module overview (`content/modules/tr2/module.md`) and TR2 lesson frontmatter/definitions (`content/modules/tr2/lessons/l1-*.md`–`l7-*.md`)
- **Verdict:** **NOT READY** (2 `broken`, 7 `rough`, 10 `nit`)

## Summary

TR3's conceptual arc, arithmetic, trace-timestamp tables, and synthetic-vs-real honesty are strong: every numeric example and derivation checked in L1, L4, L5, and L6 adds up, the synthetic origin of browser traces is stated clearly across the lessons, and the unrun vLLM and `nsys` capture commands in L2 and L3 are explicitly tagged `[unverified]`.

However, two `broken` issues block a clean cold read:

1. **L1 (`l1-a-trace-is-evidence.md:16`)** instructs the learner to "pick a stretch on the timeline, assign its category, and check your marks" immediately above a `launch-and-kernel` trace, three lessons before attribution categories are defined (L4).
2. **L2 (`l2-capturing-vllm-at-v0-33-0.md:12`)** refers to "TR8's second lesson" while linking `{{ks:T7.L2}}` (Kernelspace T7 Lesson 2, not TR8).

A third notable issue (classified `rough`) is a grading-contract mismatch between `module.md:49` (which lists `gap` and `attribute` as the two graded levels) and `l4-attribution.md:19` (which embeds `gap` in `mode: practice` with no graded `gap` block anywhere in TR3). All remaining `rough` and `nit` items are small terminology, flag-syntax, or wording fixes.

---

## Findings

### Broken

1. **`content/modules/tr3/lessons/l1-a-trace-is-evidence.md:16`** — Wrong task instruction and undefined term (`category`) before `:::trace`
   - **Quote:** `Open the synthetic trace below, pick a stretch on the timeline, assign its category, and check your marks.` (followed by `:::trace` with `tasks: [launch-and-kernel]`).
   - **Why a cold reader gets lost:** Neither "category" nor the four attribution categories (`kernel`, `copy-only`, `CPU gap`, `both idle`) have been introduced yet—they first appear in `content/modules/tr3/lessons/l4-attribution.md:14`. Worse, the embedded trace block runs `tasks: [launch-and-kernel]` (matching a launch call to its kernel), not stretch categorization. A learner following the prose literally hits an immediate mismatch.

2. **`content/modules/tr3/lessons/l2-capturing-vllm-at-v0-33-0.md:12`** — Broken module cross-reference ("TR8's second lesson")
   - **Quote:** `TR8's second lesson gives the rule for cutting warm-up before you measure ({{ks:T7.L2}}).`
   - **Why a cold reader gets lost:** A learner arriving from TR2 is in TR3; TR8 is a future module they have not seen, and the attached link `{{ks:T7.L2}}` points to Kernelspace T7 Lesson 2 (as `content/modules/tr3/module.md:34` correctly states). The prose contradicts the link.

---

### Rough

3. **`content/modules/tr3/module.md:49` vs `content/modules/tr3/lessons/l4-attribution.md:19`** — Contradiction on whether the `gap` level is graded or practice
   - **Quote (`module.md:49`):** ``Four levels run on synthetic traces made by the course's model of the step loop: `read` and `graphs` for practice, and `gap` and `attribute` graded on fresh draws.``
   - **Quote (`l4-attribution.md:16-20`):** `:::game` / `id: gap-hunt` / `level: gap` / `mode: practice` / `:::` (and no `mode: graded` block for `gap` appears anywhere in TR3).
   - **Why a cold reader gets lost:** `module.md:60` says browser-complete credit requires "the graded levels of Trace attribution," so listing `gap` as graded in the module overview while embedding it only as `practice` in L4 leaves the learner unsure whether they missed a graded level.

4. **`content/modules/tr3/module.md:20`** — Synthetic-vs-real boundary blurred in frontmatter artifact title
   - **Quote:** `title: Attribution of pinned and synthetic traces, graded on fresh draws`
   - **Why a cold reader gets lost:** The body of `module.md` (lines 32, 51, 58) states clearly that no real captures from pinned engines exist yet and every browser trace is synthetic. Calling the artifact "pinned and synthetic traces" in the frontmatter contradicts that boundary at the top of the module page.

5. **`content/modules/tr3/lessons/l2-capturing-vllm-at-v0-33-0.md:39`** — Terms used four lessons before definition (`sq`, `sk`, `sqsq`, `sqsk`)
   - **Quote:** ``Detailed annotations expand the step name to include scheduled tokens and per-phase sums (`sq`, `sk`, `sqsq`, `sqsk`)``
   - **Why a cold reader gets lost:** None of `sq`, `sk`, `sqsq`, or `sqsk` are defined in L2 or earlier; they are only explained four lessons later in `content/modules/tr3/lessons/l6-sglang-profiler-and-step-labels.md:41`.

6. **`content/modules/tr3/lessons/l2-capturing-vllm-at-v0-33-0.md:43,50`** — Ambiguous `max_iterations` boundary and distracting zero-indexing clause in `tr3.l2.p1`
   - **Quote (line 43):** ``Once running, it stops itself when the number of recorded iterations exceeds `max_iterations` (`0` means no limit)``
   - **Quote (line 50):** ``"You send `/start_profile` with `delay_iterations` set to 4 and `max_iterations` set to 6 (with schedule warm-up left at its default of 0) [synthetic]. Counting worker steps after `/start_profile` from zero, how many worker steps does the capture record?"``
   - **Why a cold reader gets lost:** On an exact-match (`rel_tol: 0`) prediction, "exceeds `max_iterations`" (`>`) can be read as allowing 7 recorded steps rather than 6 (in tension with line 14's "caps how many recorded steps the capture holds"). In addition, the clause "Counting worker steps after `/start_profile` from zero" is irrelevant when asking for a *count* of recorded steps and invites second-guessing over off-by-one indexing or whether `delay_iterations` is subtracted.

7. **`content/modules/tr3/lessons/l2-capturing-vllm-at-v0-33-0.md:14,26,74`** — Profiler kinds (`cuda`, `proton`) and `Nsight Systems` used before explanation
   - **Quote (line 14):** ``choose a profiler kind (`torch`, `cuda` or `proton`)``
   - **Quote (line 74):** ``Nsight Systems needs `perf_event_paranoid` at `2` or lower for CPU sampling``
   - **Why a cold reader gets lost:** L2 explains `torch` (line 26) and briefly names `proton` only in the closing "Go deeper" link (line 83), while leaving both the `cuda` kind and **Nsight Systems** (`nsys`) unexplained until Lesson 3 (`l3-nsys-and-cuda-graphs.md:12,24`). Yet L2's preflight section and exit check (`tr3.provider-preflight`) already test `nsys` CPU-sampling requirements.

8. **`content/modules/tr3/lessons/l3-nsys-and-cuda-graphs.md:24,36`** — Unexplained CLI syntax change for `--profiler-config`
   - **Quote (`l2-capturing-vllm-at-v0-33-0.md:34`):** ``--profiler-config '{"profiler": "torch", "torch_profiler_dir": "./traces"}'``
   - **Quote (`l3-nsys-and-cuda-graphs.md:36`):** `vllm serve Qwen/Qwen3-0.6B --profiler-config.profiler cuda`
   - **Why a cold reader gets lost:** L2 passes JSON to `--profiler-config`, whereas L3 switches silently to dotted-field syntax (`--profiler-config.profiler cuda`). Without a one-clause note that vLLM accepts both forms, a cold reader can mistake the L3 flag for a typo or a different option.

9. **`content/modules/tr3/lessons/l3-nsys-and-cuda-graphs.md:28`** — Unexplained dump of five `--pytorch=` flag values
   - **Quote:** ``For automatic CPU-side PyTorch function annotations, `nsys 2026.5` also accepts `--pytorch=functions-trace` (alongside `autograd-nvtx`, `autograd-shapes-nvtx`, `functions-trace-shapes` and `none`)``
   - **Why a cold reader gets lost:** Five flag values are listed in one parenthetical without explaining what any of them do or when a reader would pick one over another, and none of them reappear in the module.

---

### Nit

10. **`content/modules/tr3/lessons/l1-a-trace-is-evidence.md:28`** — `cudaMemcpyAsync` is used without a brief gloss (the next sentence's "the copy and kernels" implies it is an asynchronous memory copy, but a short parenthetical on first use would help).

11. **`content/modules/tr3/lessons/l1-a-trace-is-evidence.md:74,76`** — `Perfetto` is introduced by behavior ("opens Chrome JSON files directly in the browser") without first calling it a trace viewer; flow event codes `` `s`, `t` and `f` `` are not expanded (start, step, finish); and "slices" is used as a synonym for "spans" without noting it is Perfetto's terminology.

12. **`content/modules/tr3/lessons/l2-capturing-vllm-at-v0-33-0.md:28,60,65`** — `AsyncLLM` (frontend) and worker `rank` (`rank0`) are used without a brief definition; TR1 is marked optional in `module.md:34` and TR2 only covered `EngineCore`.

13. **`content/modules/tr3/lessons/l2-capturing-vllm-at-v0-33-0.md:74`** — `sysctl` and `perf_event_open` are used without a brief gloss for learners less familiar with Linux kernel controls.

14. **`content/modules/tr3/lessons/l3-nsys-and-cuda-graphs.md:14,24,26,60,67`** — Small terminology and consistency nits:
    - `NVTX` (line 14) is described ("named markers") but the acronym is not expanded; `Kineto` (line 24) is named without a one-phrase gloss.
    - Line 26 writes `--capture-range-end repeat` and then `--capture-range-end=repeat` in consecutive sentences.
    - `nvtx-live` and `nvtx-precapture` (line 60) are named without stating which `nsys` flag accepts them.
    - The comparison table (line 67) includes ``(`Layer_{}`)`` inside the vLLM `--enforce-eager` row, even though line 14 introduced `Layer_{}` specifically as Mini-SGLang's range name.

15. **`content/modules/tr3/lessons/l4-attribution.md:32`** (and `l5-floors-and-flat-curves.md:41,55`) — `TPOT` is used without expanding "time per output token" on first use in TR3.

16. **`content/modules/tr3/lessons/l5-floors-and-flat-curves.md:32`** — In ``four attention projections (`q`, `k`, `v`, `o` = `1,024 × (2,048 + 1,024 + 1,024 + 2,048) = 6,291,456`)``, showing `16 × 128 = 2,048` and `8 × 128 = 1,024` explicitly would avoid a double-take, because Qwen3-0.6B's `num_heads × head_dim` (`2,048`) is twice its `hidden_size` (`1,024`).

17. **`content/modules/tr3/lessons/l5-floors-and-flat-curves.md:37`** — Internal claim ID `` `qwen3.weights.bytes` `` leaks verbatim into learner-facing prose.

18. **`content/modules/tr3/lessons/l5-floors-and-flat-curves.md:46-48,58`** — Triton "programs" and `num_groups` (lines 46–48) are used without gloss, and `Kernels KN1` (line 58) names a course/track identifier not introduced in TR2 or TR3.

19. **`content/modules/tr3/lessons/l6-sglang-profiler-and-step-labels.md:23,37,41`** — `tr3.l6.p1` (line 23) asks about `bs=64` before line 41 mentions `bs` (recoverable from line 16's vLLM label, and line 41 never expands `bs` as "batch size"); line 37 uses `TP`, `DP`, `PP`, `EP` without expanding them.

---

## Not checked

- Interactive `gap-hunt` game levels (`read`, `graphs`, `gap`, `attribute`), synthetic `:::trace` widgets (`tr3-l1-step`, `tr3-l2-window`), and rendered UI behavior.
- Exit-check item banks (`tr3.launch-and-kernel`, `tr3.capture-window`, `tr3.provider-preflight`, `tr3.inside-a-graph`, `tr3.which-category`, `tr3.gap-cause`, `tr3.floor`, `tr3.flat-curve`) and prediction answer keys.
- The notional-machine card (`content/cards/trace-room-trace.md`) and lab definition (`tr3.profile`).
- Claim-registry targets (`{{claim:...}}`) and external links (vLLM, SGLang, PyTorch, Nsight Systems, Perfetto, MLC appendix).
- Live GPU execution of any `[unverified]` profiling commands or real trace files.

---

## Closing lines (W2b-T117)

Re-read `W2b-T116`'s changes (`which-category.ts`, `gap-hunt/copy.ts`, `trace-room-trace.md`, `flat-curve.ts`, `floor.ts`, `l1-a-trace-is-evidence.md`, `l6-sglang-profiler-and-step-labels.md`, `module.md`, `course.yaml`): all read cleanly and consistently with TR3's synthetic-first boundary and terminology.

### W2b-T115 (cold-reader audit)
- **Broken 1 (`l1-a-trace-is-evidence.md:16` wrong task instruction & undefined `category`):** Fixed — now instructs the learner to follow a launch call's correlation id to its kernel on the GPU stream, matching `tasks: [launch-and-kernel]`.
- **Broken 2 (`l2-capturing-vllm-at-v0-33-0.md:12` "TR8's second lesson" vs `{{ks:T7.L2}}`):** Fixed — clearly distinguishes `{{ks:T7.L2}}` as the linked prerequisite and notes TR8's second lesson as later coverage.
- **Rough 3 (`module.md:49` vs `l4-attribution.md:19` `gap` graded/practice mismatch):** Fixed — `module.md` now states that `read`, `graphs`, and `gap` are practice in the lessons and `attribute` is graded on fresh draws (with `gap` also playable graded on the game's page).
- **Rough 4 (`module.md:20` & `course.yaml:47` "pinned and synthetic traces"):** Fixed — updated to "Attribution of synthetic traces, graded on fresh draws".
- **Rough 5 (`l2:39` `sq`, `sk`, `sqsq`, `sqsk` before L6):** Fixed — defers the four sum abbreviations to Lesson 6 beside SGLang's step labels.
- **Rough 6 (`l2:43,50` `max_iterations` boundary & `tr3.l2.p1` zero-indexing clause):** Fixed — clarified "once `max_iterations` recorded iterations have completed" and removed the distracting zero-indexing clause from `tr3.l2.p1`.
- **Rough 7 (`l2:14,26,74` `cuda`/`proton`/Nsight Systems before L3):** Fixed — glossed `torch`, `cuda` (for NVIDIA Nsight Systems, covered in Lesson 3), and `proton` on first use in L2.
- **Rough 8 (`l3:24` JSON vs dotted `--profiler-config` syntax):** Fixed — added explicit note that vLLM accepts both forms.
- **Rough 9 (`l3:28` five unexplained `--pytorch=` values):** Fixed — trimmed to `--pytorch=functions-trace`.
- **Nits 10, 14 (consistency), 15, 16, 17, 19:** Fixed (`cudaMemcpyAsync` gloss, `--capture-range-end=repeat`, `TPOT` expansion, `16 × 128` / `8 × 128` attention projection breakdown, removed verbatim `qwen3.weights.bytes` claim ID from prose, expanded `TP/DP/PP/EP` and `bs`).
- **Remaining small nits (11, 12, 13, 14 minor glosses, 18):** Left as non-blocking polish for future content passes (all terms are recoverable from context or linked claims).
