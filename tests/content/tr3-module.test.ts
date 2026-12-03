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

const LESSON_FILES = [
  'content/modules/tr3/lessons/l1-a-trace-is-evidence.md',
  'content/modules/tr3/lessons/l2-capturing-vllm-at-v0-33-0.md',
  'content/modules/tr3/lessons/l3-nsys-and-cuda-graphs.md',
  'content/modules/tr3/lessons/l4-attribution.md',
] as const
const MODULE_FILE = 'content/modules/tr3/module.md'
const CLAIMS_FILE = 'content/claims/tr3.yaml'

const result = compileContent({ root: repo })
const lesson1 = read(LESSON_FILES[0])
const lesson2 = read(LESSON_FILES[1])
const lesson3 = read(LESSON_FILES[2])
const lesson4 = read(LESSON_FILES[3])
const moduleText = read(MODULE_FILE)

const TO_COME_KCS = [
  'tr3.step-floor',
  'tr3.flat-curve',
] as const

const TO_COME_CLAIMS = [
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
  'sglang.profiling.capture-range',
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

  test('lesson 2 gives warm-up pointer to TR8, unverified command tag, and Proton pointer', () => {
    expect(lesson2).toContain("TR8's second lesson")
    expect(lesson2).toContain('[unverified]')
    expect(lesson2).toContain('Find the Most Expensive Kernel with Proton')
  })

  test('lesson 3 has graph-on vs graph-off table with "What else changed", stream card (a), and omits Queue Dur', () => {
    expect(lesson3).toContain('| Mode | What the timeline shows | What disappears | What else changed |')
    expect(lesson3).toContain('An empty stretch on one GPU stream is not an idle GPU')
    expect(lesson3).not.toContain('Queue Dur')
  })

  test('lesson 4 carries rule 11 form with GAP_WORD, maps CPU gap to TR2 bubble, and uses graded attribute', () => {
    expect(lesson4).toContain('```text\nstep time = GPU-busy + CPU gap + both idle\n```')
    expect(lesson4).toContain('a CPU gap is the bubble of TR2 as a trace shows it.')
    expect(lesson4).toContain('level: attribute\nmode: graded')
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
  titles: [
    'A trace is evidence: tracks, spans, correlation ids and flows',
    'Capturing vLLM at v0.33.0: `--profiler-config`, a chosen step window, Perfetto',
    'nsys and CUDA graphs: node-level traces, and what disappears inside a graph',
    'Attribution: every nanosecond in one category, and the cause of a gap',
  ],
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
