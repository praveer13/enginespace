/**
 * `tr0.merged-projection`: output rows and element counts of merged projections in engine-style model code (`qkv_proj` and
 * `gate_up_proj` in Mini-SGLang's Qwen3; TR0 lesson 5; KC `tr0.decoder-forward`).
 *
 * Plan (W2b-T132):
 *   - `qkv-rows`: given `num_attention_heads`, `num_key_value_heads`, and `head_dim`, compute the output row count of `qkv_proj`:
 *     `(heads + 2 * kv_heads) * head_dim`. Numeric, exact.
 *   - `gate-up-rows`: given `hidden_size` and `intermediate_size`, compute the output row count of `gate_up_proj` (`2 * intermediate_size`)
 *     or its weight element count (`2 * intermediate_size * hidden_size`). Numeric, exact.
 *
 * Every first step of `solution` states the rule alone (no scene figure, no key), so level 1 part-worked never leaks the answer.
 * Pure TypeScript: no DOM, no clock, no entropy.
 */
import { finishItem, itemRng, resolveVariant } from '../../draw'
import { gradeNumeric } from '../../grade'
import type { DiagnosisRule } from '../../grade'
import { code, num, rich } from '../../rich'
import type { Gen, Item, Level, Step, VariantSpec } from '../../types'
import { derived, EXACT, oneOf, workedPart } from './kit'

const FAMILY = 'tr0.merged-projection'
const VERSION = 1
const KC = 'tr0.decoder-forward'

const VARIANTS: readonly VariantSpec[] = [
  { id: 'qkv-rows', title: 'Output rows of a merged QKV projection', kcs: [KC], levels: [0, 1, 2, 3] },
  { id: 'gate-up-rows', title: 'Output rows of a merged gate-up projection', kcs: [KC], levels: [0, 1, 2, 3] },
]

type VariantId = 'qkv-rows' | 'gate-up-rows'
const isVariant = (id: string): id is VariantId => VARIANTS.some((variant) => variant.id === id)

interface MergedScene {
  readonly hidden: number
  readonly heads: number
  readonly kvHeads: number
  readonly headDim: number
  readonly intermediate: number
}

const HIDDENS = [512, 640, 768, 896, 1024, 1280, 1536, 1792, 2048, 2560, 3072, 4096] as const
const HEADS = [8, 12, 16, 20, 24, 28, 32, 40] as const
const HEAD_DIMS = [32, 48, 64, 80, 96, 112, 128, 160, 192] as const
const GROUPS = [2, 4] as const
const INTERMEDIATES = [1536, 2048, 2560, 3072, 3584, 4096, 4608, 5120, 6144, 7168, 8192, 9216, 11008, 12288] as const

function drawScene(variant: VariantId, level: Level, seed: number, purpose: string): MergedScene {
  const rng = itemRng(FAMILY, variant, level, seed, purpose)
  const hidden = oneOf(rng, HIDDENS)
  const heads = oneOf(rng, HEADS)
  const kvHeads = Math.max(2, heads / oneOf(rng, GROUPS))
  const headDim = oneOf(rng, HEAD_DIMS)
  const intermediate = oneOf(rng, INTERMEDIATES)
  return { hidden, heads, kvHeads, headDim, intermediate }
}

function answerOf(variant: VariantId, s: MergedScene): number {
  return variant === 'qkv-rows' ? (s.heads + 2 * s.kvHeads) * s.headDim : 2 * s.intermediate
}

function stepsOf(variant: VariantId, s: MergedScene): Step[] {
  if (variant === 'qkv-rows') {
    const q = s.heads * s.headDim
    const kv = s.kvHeads * s.headDim
    const total = q + 2 * kv
    return [
      { text: rich('A merged QKV projection stacks the query rows, key rows, and value rows along the output dimension.') },
      {
        text: rich(
          'Query rows = ',
          num(s.heads),
          ' × ',
          num(s.headDim),
          ' = ',
          num(q),
          '; key and value each take ',
          num(s.kvHeads),
          ' × ',
          num(s.headDim),
          ' = ',
          num(kv),
          ', so ',
          num(q),
          ' + ',
          num(kv),
          ' + ',
          num(kv),
          ' = ',
          derived(total, 'rows'),
          '.',
        ),
        result: derived(total, 'rows'),
      },
    ]
  }
  const total = 2 * s.intermediate
  return [
    { text: rich('A merged gate-up projection stacks the gate projection and the up projection side by side, doubling the MLP intermediate width.') },
    {
      text: rich('Gate and up each produce ', num(s.intermediate, { unit: 'rows' }), ', so together they have ', num(s.intermediate), ' + ', num(s.intermediate), ' = ', derived(total, 'rows'), '.'),
      result: derived(total, 'rows'),
    },
  ]
}

function sceneOfItem(item: Pick<Item, 'params'>): MergedScene {
  const { hidden, heads, kvHeads, headDim, intermediate } = item.params
  if (
    typeof hidden !== 'number' ||
    typeof heads !== 'number' ||
    typeof kvHeads !== 'number' ||
    typeof headDim !== 'number' ||
    typeof intermediate !== 'number'
  ) {
    throw new TypeError(`${FAMILY}: malformed params`)
  }
  return { hidden, heads, kvHeads, headDim, intermediate }
}

const DIAGNOSE: DiagnosisRule = (item, value) => {
  const s = sceneOfItem(item)
  if (item.variant === 'qkv-rows') {
    if (value === 3 * s.heads * s.headDim) {
      return { id: `${FAMILY}.mha-for-gqa`, message: rich('That assumes keys and values have as many heads as queries. With grouped-query attention, K and V each use num_key_value_heads.') }
    }
    if (value === (s.heads + s.kvHeads) * s.headDim) {
      return { id: `${FAMILY}.missed-v`, message: rich('That adds Q and K only. The merged weight holds Q, K, and V together.') }
    }
    if (value === s.heads * s.headDim) {
      return { id: `${FAMILY}.q-only`, message: rich('That is Q alone. Add both K and V rows for the merged QKV projection.') }
    }
    return null
  }
  if (value === s.intermediate) {
    return { id: `${FAMILY}.single-proj`, message: rich('That is one projection (gate or up alone). Merging both doubles the output rows.') }
  }
  if (value === s.intermediate + s.hidden) {
    return { id: `${FAMILY}.added-hidden`, message: rich('Both gate_proj and up_proj output intermediate_size rows; neither outputs hidden_size.') }
  }
  return null
}

function build(spec: VariantSpec, level: Level, seed: number): Item {
  const gen = { id: FAMILY, version: VERSION }
  const variant = spec.id as VariantId
  const s = drawScene(variant, level, seed, 'scene')
  const key = answerOf(variant, s)
  const stem =
    variant === 'qkv-rows'
      ? rich(
          'An engine merges ',
          code('q_proj'),
          ', ',
          code('k_proj'),
          ', and ',
          code('v_proj'),
          ' into one ',
          code('qkv_proj'),
          ' for a model with hidden size ',
          num(s.hidden),
          ', ',
          num(s.heads, { unit: 'heads' }),
          ' for queries, ',
          num(s.kvHeads, { unit: 'heads' }),
          ' for keys and values, and head size ',
          num(s.headDim),
          '. How many output rows does ',
          code('qkv_proj'),
          ' have?',
        )
      : rich(
          'An engine merges ',
          code('gate_proj'),
          ' and ',
          code('up_proj'),
          ' into one ',
          code('gate_up_proj'),
          ' for a model with hidden size ',
          num(s.hidden),
          ' and MLP intermediate size ',
          num(s.intermediate),
          '. How many output rows does ',
          code('gate_up_proj'),
          ' have?',
        )
  return finishItem(gen, {
    variant: spec.id,
    level,
    seed,
    kcs: spec.kcs,
    givens: [],
    params: { hidden: s.hidden, heads: s.heads, kvHeads: s.kvHeads, headDim: s.headDim, intermediate: s.intermediate },
    stem,
    worked: workedPart(level, stepsOf(variant, s), (attempt) => {
      const other = drawScene(variant, level, seed, `example-${attempt}`)
      return answerOf(variant, other) === key ? null : stepsOf(variant, other)
    }),
    answer: {
      kind: 'numeric',
      label: 'output rows',
      unit: 'rows',
      truth: key,
      tolerance: EXACT,
    },
  })
}

const FAMILY_SHAPE = { id: FAMILY, variants: VARIANTS } as const

export const mergedProjection: Gen = {
  id: FAMILY,
  version: VERSION,
  title: 'Merged projections in engine code',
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
