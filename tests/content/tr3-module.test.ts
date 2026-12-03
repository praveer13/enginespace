/*
 * TR3's module page and its lessons, published lesson by lesson. The module kit (module-kit.ts) runs every check a built module owes,
 * and names what the lessons still to be written take up (`toCome`). Beyond the kit, this file holds what TR3 owes the rest of the course:
 *
 *   - every synthetic number lesson 1 prints is recomputed from `tests/content/tr3-demos.ts`, with the day and commit printed beside the table;
 *   - lesson 1's first act is a synthetic `:::trace` block inside the first 200 words (under a minute of reading);
 *   - lesson 1 says that the span names are the model's because the course has opened no trace of the pinned engine, and that a duration in a
 *     profile is read inside that profile;
 *   - the module page's first screen says the browser traces are synthetic (made by the course's model) and the lab is not published yet,
 *     lists Real traces and Your trace as plain lines with no level id, task id, "owner" or "pinned", holds its prerequisite prose to the
 *     union of the built lessons' `builds_on` lines, and leaves the front page's Start at TR1 lesson 1.
 */
import { describe, expect, test } from 'bun:test'
import type { ContentIndex } from '@es/schema'
import { compileContent } from '../../scripts/content/build.ts'
import { findTables, moduleKit } from './module-kit.ts'
import { l1LaunchRows, l1StepWindow, MODEL_TABLES, PREDICTIONS } from './tr3-demos.ts'
import { read, repo } from './support.ts'

const LESSON_FILES = ['content/modules/tr3/lessons/l1-a-trace-is-evidence.md'] as const
const MODULE_FILE = 'content/modules/tr3/module.md'
const CLAIMS_FILE = 'content/claims/tr3.yaml'

const result = compileContent({ root: repo })
const lesson1 = read(LESSON_FILES[0])
const moduleText = read(MODULE_FILE)

const TO_COME_KCS = [
  'tr3.capture-window',
  'tr3.graph-traces',
  'tr3.partition',
  'tr3.gap-cause',
  'tr3.step-floor',
  'tr3.flat-curve',
  'tr3.provider-preflight',
] as const

const TO_COME_CLAIMS = [
  'vllm.profiling.choose-torch',
  'vllm.profiling.config-flag',
  'vllm.profiling.config-since',
  'vllm.profiling.kinds',
  'vllm.profiling.torch-needs-dir',
  'vllm.profiling.activities-default',
  'vllm.profiling.cuda-only-activity',
  'vllm.profiling.bench-profile-flag',
  'vllm.profiling.trace-name',
  'vllm.profiling.frontend-trace-name',
  'vllm.profiling.prefix-name',
  'vllm.profiling.flush-time',
  'vllm.profiling.start-stop-http',
  'vllm.profiling.delay-iterations',
  'vllm.profiling.max-iterations',
  'vllm.profiling.frontend-whole-range',
  'vllm.profiling.second-start',
  'vllm.profiling.warmup-default',
  'vllm.profiling.active-default',
  'vllm.profiling.warmup-discarded',
  'vllm.profiling.step-annotation-detailed',
  'vllm.profiling.annotation-wraps-execute',
  'vllm.profiling.annotation-counts-step',
  'vllm.profiling.delay-counts-steps',
  'vllm.profiling.max-stops',
  'vllm.profiling.warmup-not-counted',
  'vllm.profiling.schedule-built',
  'vllm.profiling.schedule-once',
  'vllm.profiling.torch-range',
  'vllm.profiling.cuda-range',
  'vllm.profiling.cuda-kind-api',
  'vllm.profiling.nsys-spawn',
  'vllm.profiling.nsys-server-flags',
  'vllm.profiling.nsys-per-run',
  'vllm.profiling.proton-graph-attribution',
  'vllm.profiling.proton-chrome-eager',
  'vllm.install.cuda13-driver',
  'vllm.install.compat-drivers',
  'vllm.install.compat-gpus',
  'vllm.install.doc-default-cuda',
  'vllm.mrv2.temperature-early-return',
  'vllm.mrv2.gumbel-sample-grid',
  'vllm.mrv2.gumbel-sample-local',
  'vllm.mrv2.slot-mapping-grid',
  'vllm.mrv2.slot-mapping-pad',
  'vllm.mrv2.pos-seq-lens-pad',
  'vllm.mrv2.prepare-prefill-skip',
  'sglang.profiling.dir-default',
  'sglang.profiling.num-steps',
  'sglang.profiling.start-step',
  'sglang.profiling.step-range',
  'sglang.profiling.detailed-annotations',
  'sglang.profiling.step-marker-track',
  'sglang.profiling.step-label-base',
  'sglang.profiling.step-label-phases',
  'sglang.profiling.step-label-extend',
  'sglang.profiling.step-label-mixed',
  'sglang.profiling.step-label-sums',
  'sglang.profiling.labels-graph-identical',
  'sglang.profiling.auto-stop',
  'sglang.profiling.trace-names',
  'sglang.profiling.graph-hides-source',
  'sglang.profiling.nvtx-in-graphs',
  'sglang.profiling.nsys-flags',
  'sglang.profiling.capture-range',
  'torch.profiler.schedule-order',
  'torch.profiler.warmup-skew',
  'torch.profiler.trace-file-name',
  'torch.profiler.worker-name-default',
  'nsys.paranoid-level',
  'nsys.paranoid-2-gaps',
  'nsys.paranoid-host-container',
  'nsys.graph-trace-default',
  'nsys.graph-trace-node',
  'nsys.nvtx-live',
  'nsys.nvtx-precapture',
  'nsys.capture-range',
  'nsys.capture-range-repeat',
  'nsys.trace-fork-before-exec',
  'nsys.pytorch-annotations',
] as const

describe('TR3 lesson 1: synthetic numbers, first act and honesty rules', () => {
  test('the step 5 window and first launch call numbers match specimenTrace(7)', () => {
    const w = l1StepWindow()
    expect(lesson1).toContain(`\`${w.fromNs.toLocaleString('en-US')} ns\` to \`${w.toNs.toLocaleString('en-US')} ns\` [synthetic]`)
    expect(lesson1).toContain(`\`${w.lengthNs.toLocaleString('en-US')} ns\``)
    const [first] = l1LaunchRows(4)
    expect(lesson1).toContain(`\`${first.callStartNs.toLocaleString('en-US')} ns\``)
    expect(lesson1).toContain(`\`${first.callDurNs.toLocaleString('en-US')} ns\``)
    expect(lesson1).toContain(`\`${first.callEndNs.toLocaleString('en-US')} ns\` [synthetic]`)
    expect(lesson1).toContain(`\`${first.kernelStartNs.toLocaleString('en-US')} ns\` [synthetic]`)
    expect(lesson1).toContain(`\`${first.lagNs.toLocaleString('en-US')} ns\` after the call returned [derived]`)
  })

  test('the model table carries the day and commit it was printed at', () => {
    const [table] = findTables(lesson1).filter((t) => t.header === MODEL_TABLES[0].header)
    expect(table).toBeDefined()
    expect(table.caption).toMatch(/Printed by the course's model on \d{4}-\d{2}-\d{2} at `[0-9a-f]{7}`\./)
  })

  test('first act (synthetic trace block) arrives within 200 words (under 60 seconds of reading)', () => {
    const body = lesson1.replace(/^---\n[\s\S]*?\n---\n/, '')
    const beforeTrace = body.split(':::trace')[0] ?? ''
    const words = beforeTrace.trim().split(/\s+/).filter(Boolean).length
    expect(words).toBeGreaterThan(40)
    expect(words).toBeLessThanOrEqual(200)
  })

  test('states that span names are the model\'s because no real vLLM trace has been opened, and reads durations inside one profile', () => {
    expect(lesson1).toContain('the course has opened no trace of the pinned engine')
    expect(lesson1).toContain('a duration in a profile is read inside that profile.')
  })

  test('tr3.l1.p1 two-stream lag is 29 µs (55 − 26), matching correlation id 43 after traceBuilder sorts spans', () => {
    expect(PREDICTIONS['tr3.l1.p1'].reference()).toBe(29)
  })
})

describe('TR3 module page: synthetic first screen, WAIT lines, prerequisites and Start', () => {
  test('first screen (first two sentences) states synthetic model traces and unpublished lab, and WAIT lines omit banned words', () => {
    const body = moduleText.replace(/^---\n[\s\S]*?\n---\n/, '')
    const firstPara = body.split('\n\n')[0] ?? ''
    const firstTwoSentences = firstPara.split(/(?<=\.)\s+/).slice(0, 2).join(' ')
    expect(firstTwoSentences).toContain("made by the course's model of the step loop")
    expect(firstTwoSentences).toContain('not published yet')
    expect(moduleText).toContain('Traces captured from vLLM on real GPUs are not recorded yet.')
    expect(moduleText).toContain('Opening a trace of your own arrives with the profiling lab, which is not published yet.')
    expect(moduleText).not.toMatch(/\bowner\b/i)
    expect(moduleText).not.toMatch(/\b(?:pinned|yours)\b(?=\s*[,.:)])/i)
  })

  test('the module page prerequisite prose names the union of the built lessons\' builds_on references', () => {
    const lessonRefs = new Set<string>()
    for (const file of LESSON_FILES) {
      const text = read(file)
      const m = /^builds_on:\s*\[([^\]]*)\]/m.exec(text)
      if (m) {
        for (const item of m[1].split(',').map((s) => s.trim()).filter(Boolean)) lessonRefs.add(item)
      }
    }
    for (const ref of lessonRefs) expect(moduleText).toContain(`{{${ref}}}`)
  })

  test("the front page's Start still names TR1 lesson 1, and TR3 is published", () => {
    const out = result.outputs.find((o) => o.path === 'src/content/generated/index.json')
    const index = JSON.parse(out?.text ?? '{}') as ContentIndex
    expect(index.firstLesson?.module).toBe('tr1')
    expect(index.firstLesson?.route).toMatch(/^\/m\/tr1\/l1-/)
    expect(index.modules.find((m) => m.id === 'tr3')?.published).toBe(true)
  })
})

moduleKit({
  id: 'tr3',
  result,
  lessonFiles: LESSON_FILES,
  moduleFile: MODULE_FILE,
  claimsFile: CLAIMS_FILE,
  titles: ['A trace is evidence: tracks, spans, correlation ids and flows'],
  labs: [{ id: 'tr3.profile', lane: 'F', stages: ['s1', 's2', 's3', 's4', 's5'] }],
  announces: 'It runs on a GPU, outside the browser, and is not published yet',
  demosFile: 'tests/content/tr3-demos.ts',
  modelTables: MODEL_TABLES,
  allowSyntheticTraces: true,
  toCome: {
    kcs: TO_COME_KCS,
    claims: TO_COME_CLAIMS,
  },
})
