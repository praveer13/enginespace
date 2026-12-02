/**
 * `tr0.kv-cache-contract`: rotary position numbering and causal mask geometry under the KV-cache contract (TR0 lesson 3; KC
 * `tr0.kv-cache-contract`).
 *
 * Plan (W2b-T131):
 *   - `rope-pos`: given a KV cache holding `cached` positions and `fresh` new tokens arriving in this step, ask for the rotary position
 *     index of the last new token (`cached + fresh - 1`) or the first new token (`cached`), or the total positions held in the cache
 *     after the step (`cached + fresh`). Numeric, exact.
 *   - `mask-cells`: given `cached` positions in the KV cache and `fresh` new query tokens, ask how many entries one head's causal mask
 *     has (`fresh * (cached + fresh)`): one row per new token across all cached positions plus the new tokens. Numeric, exact.
 *
 * Every first step of `solution` states the rule alone (no scene figure, no key), so level 1 part-worked never leaks the answer.
 * Pure TypeScript: no DOM, no clock, no entropy.
 */
import { between } from '@es/sim/core'
import { finishItem, itemRng, resolveVariant } from '../../draw'
import { gradeNumeric } from '../../grade'
import type { DiagnosisRule } from '../../grade'
import { num, rich } from '../../rich'
import type { Gen, Item, Level, Step, VariantSpec } from '../../types'
import { derived, EXACT, oneOf, workedPart } from './kit'

const FAMILY = 'tr0.kv-cache-contract'
const VERSION = 1
const KC = 'tr0.kv-cache-contract'

const VARIANTS: readonly VariantSpec[] = [
  { id: 'rope-pos', title: 'Rotary position with a KV cache', kcs: [KC], levels: [0, 1, 2, 3] },
  { id: 'mask-cells', title: 'Entries of the causal mask with a KV cache', kcs: [KC], levels: [0, 1, 2, 3] },
]

type VariantId = 'rope-pos' | 'mask-cells'
const isVariant = (id: string): id is VariantId => VARIANTS.some((variant) => variant.id === id)

type Ask = 'first-pos' | 'last-pos' | 'after-len'

interface CacheScene {
  readonly cached: number
  readonly fresh: number
  readonly ask: Ask
}

function drawScene(variant: VariantId, level: Level, seed: number, purpose: string): CacheScene {
  const rng = itemRng(FAMILY, variant, level, seed, purpose)
  const cached = between(rng, 8, 96)
  const fresh = variant === 'mask-cells' ? between(rng, 2, 12) : level <= 1 ? between(rng, 1, 6) : between(rng, 2, 12)
  const ask: Ask = variant === 'mask-cells' ? 'after-len' : oneOf(rng, ['first-pos', 'last-pos', 'after-len'] as const)
  return { cached, fresh, ask }
}

function answerOf(variant: VariantId, s: CacheScene): number {
  if (variant === 'mask-cells') return s.fresh * (s.cached + s.fresh)
  if (s.ask === 'first-pos') return s.cached
  if (s.ask === 'last-pos') return s.cached + s.fresh - 1
  return s.cached + s.fresh
}

function stepsOf(variant: VariantId, s: CacheScene): Step[] {
  const total = s.cached + s.fresh
  if (variant === 'mask-cells') {
    const cells = s.fresh * total
    return [
      { text: rich('With a KV cache, the causal mask has one row for each new query token and one column for every position in the cache after appending the new tokens.') },
      {
        text: rich(
          'Rows = ',
          num(s.fresh),
          ', columns = ',
          num(s.cached),
          ' + ',
          num(s.fresh),
          ' = ',
          num(total),
          ', so ',
          num(s.fresh),
          ' × ',
          num(total),
          ' = ',
          derived(cells, 'entries'),
          '.',
        ),
        result: derived(cells, 'entries'),
      },
    ]
  }
  if (s.ask === 'first-pos') {
    return [
      { text: rich('Positions count from zero, so the first new token takes the index equal to the count of positions already in the cache.') },
      { text: rich('With ', num(s.cached, { unit: 'positions' }), ' already cached, the first new token sits at position ', derived(s.cached, 'position'), '.'), result: derived(s.cached, 'position') },
    ]
  }
  if (s.ask === 'last-pos') {
    const last = total - 1
    return [
      { text: rich('New tokens are numbered consecutively starting at the current cache length, and positions count from zero.') },
      {
        text: rich('The new tokens take positions ', num(s.cached), ' through ', num(s.cached), ' + ', num(s.fresh), ' minus one, which is ', derived(last, 'position'), '.'),
        result: derived(last, 'position'),
      },
    ]
  }
  return [
    { text: rich('After a cached step, the KV cache holds the previous positions plus the newly appended tokens.') },
    { text: rich(num(s.cached), ' + ', num(s.fresh), ' = ', derived(total, 'positions'), '.'), result: derived(total, 'positions') },
  ]
}

function sceneOfItem(item: Pick<Item, 'params'>): CacheScene {
  const { cached, fresh, ask } = item.params
  if (typeof cached !== 'number' || typeof fresh !== 'number' || (ask !== 'first-pos' && ask !== 'last-pos' && ask !== 'after-len')) {
    throw new TypeError(`${FAMILY}: malformed params`)
  }
  return { cached, fresh, ask }
}

const DIAGNOSE: DiagnosisRule = (item, value) => {
  const s = sceneOfItem(item)
  const total = s.cached + s.fresh
  if (item.variant === 'mask-cells') {
    if (value === total * total) {
      return { id: `${FAMILY}.square-mask`, message: rich('That is a full recompute mask. With a KV cache, queries run only for the new tokens, not the cached prefix.') }
    }
    if (value === s.fresh * s.fresh) {
      return { id: `${FAMILY}.dropped-cache`, message: rich('That ignores the cached keys. Each new token attends to every cached position as well as the new tokens up to itself.') }
    }
    if (value === s.fresh * s.cached) {
      return { id: `${FAMILY}.dropped-self`, message: rich('That counts only the previously cached positions. Each new token also attends to itself and earlier new tokens in this step.') }
    }
    return null
  }
  if (s.ask === 'first-pos' && value === 0) {
    return { id: `${FAMILY}.zero-offset`, message: rich('Position 0 belongs to the first token of the prefix. Starting at 0 rotates the new token as if the cache were empty.') }
  }
  if (s.ask === 'first-pos' && value === s.cached + 1) {
    return { id: `${FAMILY}.one-indexed`, message: rich('Positions count from zero: cached positions occupy 0 through cached − 1, so the next position is the cache length itself.') }
  }
  if (s.ask === 'last-pos' && value === total) {
    return { id: `${FAMILY}.off-by-one`, message: rich('Positions count from zero, so the last index is one less than the total length.') }
  }
  if (s.ask === 'last-pos' && value === s.fresh - 1) {
    return { id: `${FAMILY}.forgot-cached`, message: rich('That numbers the new tokens from 0 instead of continuing from the cache length.') }
  }
  return null
}

function build(spec: VariantSpec, level: Level, seed: number): Item {
  const gen = { id: FAMILY, version: VERSION }
  const variant = spec.id as VariantId
  const s = drawScene(variant, level, seed, 'scene')
  const key = answerOf(variant, s)
  const stem =
    variant === 'mask-cells'
      ? rich(
          'A KV cache already holds ',
          num(s.cached, { unit: 'positions' }),
          ', and the next step feeds ',
          num(s.fresh, { unit: 'tokens' }),
          '. How many entries does one head’s causal mask have for this step?',
        )
      : s.ask === 'first-pos'
        ? rich(
            'A KV cache already holds ',
            num(s.cached, { unit: 'positions' }),
            ' (indices zero through ',
            num(s.cached - 1),
            '), and the next step feeds ',
            num(s.fresh, { unit: 'tokens' }),
            '. What rotary position index does the first new token receive?',
          )
        : s.ask === 'last-pos'
          ? rich(
              'A KV cache already holds ',
              num(s.cached, { unit: 'positions' }),
              ' (indices zero through ',
              num(s.cached - 1),
              '), and the next step feeds ',
              num(s.fresh, { unit: 'tokens' }),
              '. What rotary position index does the last new token receive?',
            )
          : rich(
              'A KV cache already holds ',
              num(s.cached, { unit: 'positions' }),
              ', and the next step feeds ',
              num(s.fresh, { unit: 'tokens' }),
              '. How many positions does the cache hold after this step?',
            )
  const unit = variant === 'mask-cells' ? 'entries' : s.ask === 'after-len' ? 'positions' : 'position'
  return finishItem(gen, {
    variant: spec.id,
    level,
    seed,
    kcs: spec.kcs,
    givens: [],
    params: { cached: s.cached, fresh: s.fresh, ask: s.ask },
    stem,
    worked: workedPart(level, stepsOf(variant, s), (attempt) => {
      const other = drawScene(variant, level, seed, `example-${attempt}`)
      return answerOf(variant, other) === key ? null : stepsOf(variant, other)
    }),
    answer: {
      kind: 'numeric',
      label: variant === 'mask-cells' ? 'entries in the causal mask' : s.ask === 'after-len' ? 'positions in the cache' : 'rotary position index',
      unit,
      truth: key,
      tolerance: EXACT,
    },
  })
}

const FAMILY_SHAPE = { id: FAMILY, variants: VARIANTS } as const

export const kvCacheContract: Gen = {
  id: FAMILY,
  version: VERSION,
  title: 'Positions and masks with a KV cache',
  kcs: [KC],
  variants: VARIANTS,
  make(seed, level, variant) {
    return build(resolveVariant(FAMILY_SHAPE, seed, level, variant), level, seed)
  },
  band: () => true,
  grade: (item, response) => gradeNumeric(item, response, [DIAGNOSE]),
  solution(item) {
    if (!isVariant(item.variant)) throw new RangeError(`${FAMILY} has no variant "${item.variant}"`)
    return stepsOf(item.variant, sceneOfItem(item))
  },
}
