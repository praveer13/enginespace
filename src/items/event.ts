import type { Draft } from '@es/ledger'
import type { ItemResult } from '@es/play/items/attempt'

/*
 * An answered item as the ledger takes it (ARCHITECTURE §7.2): an `item` event whose ref names the family and variant, whose
 * `provenance` says how the seed was drawn, and whose `data.answer` is the learner's response with the level it was made at. It
 * holds the seed and the fingerprint, so grading can run again (packages/play/items/regrade.ts), and it holds no key, no solution
 * and no time (nothing in this course is graded on speed).
 */
const LESSON_ID = /^(?:tr[0-8][ab]?|capstone)\.l[0-9]+$/

export function itemDraft(result: ItemResult, lesson?: string): Draft<'item'> {
  const scoped = lesson !== undefined && LESSON_ID.test(lesson)
  return {
    kind: 'item',
    ref: result.ref,
    score: result.score,
    ok: result.ok,
    provenance: result.provenance,
    seed: result.seed,
    ...(result.conf === undefined ? {} : { conf: result.conf }),
    rev: result.rev,
    data: scoped ? { answer: result.answer, lesson } : { answer: result.answer },
  }
}
