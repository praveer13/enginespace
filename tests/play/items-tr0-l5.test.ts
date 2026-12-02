/*
 * W2b-T132: TR0 lesson 5's two new item families (`tr0.merged-projection`, `tr0.launch-grid`).
 * Holds that both families are numeric, deterministic, grade exact answers, never leak their key in a level-1 first step,
 * stay well below the 15% blind pass bound, and that lesson 5's Exit check asks only lesson 5's three KCs.
 */
import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { familyById, fixedSeeds, plain } from '@es/play/items'
import { launchGrid } from '@es/play/items/families/tr0/launch-grid'
import { mergedProjection } from '@es/play/items/families/tr0/merged-projection'
import type { Gen, Level } from '@es/play/items/types'

const root = path.resolve(import.meta.dirname, '../..')
const L5_FAMILIES: readonly Gen[] = [mergedProjection, launchGrid]
const L5_KCS = new Set(['tr0.decoder-forward', 'tr0.hidden-syncs', 'tr0.triton-program-model'])
const SEEDS = fixedSeeds(200, 0x132)

describe('W2b-T132: TR0 lesson 5 item families', () => {
  for (const gen of L5_FAMILIES) {
    describe(gen.id, () => {
      test('every variant is numeric, deterministic, and passes its own key across seeds and levels', () => {
        for (const variant of gen.variants) {
          for (const level of [0, 1, 2, 3] as const satisfies readonly Level[]) {
            for (const seed of SEEDS.slice(0, 40)) {
              const a = gen.make(seed, level, variant.id)
              const b = gen.make(seed, level, variant.id)
              expect(a).toEqual(b)
              expect(a.answer.kind).toBe('numeric')
              if (a.answer.kind !== 'numeric') continue
              expect(gen.grade(a, { kind: 'numeric', value: a.answer.truth }).ok).toBe(true)
              expect(gen.grade(a, { kind: 'numeric', value: a.answer.truth + 1 }).ok).toBe(false)
              expect(gen.solution(a).length).toBeGreaterThanOrEqual(2)
            }
          }
        }
      })

      test('level 1 first step holds neither the key nor any scene digit', () => {
        for (const variant of gen.variants) {
          for (const seed of SEEDS) {
            const item = gen.make(seed, 1, variant.id)
            expect(item.worked.length).toBe(1)
            const [first] = item.worked
            expect(first.result).toBeUndefined()
            const text = plain(first.text)
            expect(/\d/.test(text), `${gen.id}/${variant.id} seed ${seed}: ${text}`).toBe(false)
          }
        }
      })

      test('blind constant-guess pass rate is at most 15% over 200 seeds', () => {
        for (const variant of gen.variants) {
          const counts = new Map<number, number>()
          for (const seed of SEEDS) {
            const item = gen.make(seed, 2, variant.id)
            if (item.answer.kind !== 'numeric') throw new Error('expected numeric')
            counts.set(item.answer.truth, (counts.get(item.answer.truth) ?? 0) + 1)
          }
          const best = Math.max(...counts.values()) / SEEDS.length
          expect(best, `${gen.id}/${variant.id} best constant blind rate`).toBeLessThanOrEqual(0.15)
        }
      })
    })
  }

  test('TR0 lesson 5 Exit check asks only lesson 5 KCs and covers all three', () => {
    const md = readFileSync(path.join(root, 'content/modules/tr0/lessons/l5-engine-style-model-code.md'), 'utf8')
    const exit = md.slice(md.indexOf('\n## Exit check'))
    const families = [...exit.matchAll(/:::item\nfamily: ([\w.-]+)/g)].map((m) => m[1])
    expect(families).toEqual(['tr0.merged-projection', 'tr0.launch-grid', 'tr0.find-the-sync'])
    const askedKcs = new Set<string>()
    for (const id of families) {
      const gen = familyById(id)
      expect(gen, id).toBeDefined()
      for (const kc of gen?.kcs ?? []) {
        expect(L5_KCS.has(kc), `${id} asks non-L5 KC ${kc}`).toBe(true)
        askedKcs.add(kc)
      }
    }
    expect(askedKcs).toEqual(L5_KCS)
  })
})
