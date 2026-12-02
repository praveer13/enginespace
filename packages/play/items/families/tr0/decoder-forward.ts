/**
 * `tr0.decoder-forward`: tensor shapes, attention reshape strides, and score counts through one decoder layer (TR0 lesson 3; KC
 * `tr0.decoder-forward`).
 *
 * Plan (W2b-T131):
 *   - `attn-stride`: given a batch-1 prompt of `seq` tokens, `heads` query heads, and `head_dim`, compute the stride of a named
 *     dimension after the attention reshape (`view(1, seq, heads, head_dim)` then `transpose(1, 2)`, or the return `transpose(1, 2)`
 *     from contiguous `(1, heads, seq, head_dim)`). Computed directly by `@es/sim/tensor`. Numeric, exact.
 *   - `score-elements`: given `seq` tokens, `heads` query heads, `kv_heads` key-value heads, and `head_dim`, ask for the number of
 *     attention score entries (`heads * seq * seq`) produced in one batch-1 layer forward. Numeric, exact.
 *
 * Every first step of `solution` states the rule alone (no scene figure, no key), so level 1 part-worked never leaks the answer.
 * Pure TypeScript: no DOM, no clock, no entropy.
 */
import { between } from '@es/sim/core'
import { applyOp, contiguousView } from '@es/sim/tensor'
import { finishItem, itemRng, resolveVariant } from '../../draw'
import { gradeNumeric } from '../../grade'
import type { DiagnosisRule } from '../../grade'
import { code, num, rich } from '../../rich'
import type { Gen, Item, Level, Step, VariantSpec } from '../../types'
import { derived, ELEMENTS, EXACT, oneOf, workedPart } from './kit'

const FAMILY = 'tr0.decoder-forward'
const VERSION = 1
const KC = 'tr0.decoder-forward'

const VARIANTS: readonly VariantSpec[] = [
  { id: 'attn-stride', title: 'Stride after an attention transpose', kcs: [KC], levels: [0, 1, 2, 3] },
  { id: 'score-elements', title: 'Attention score entries in one layer', kcs: [KC], levels: [0, 1, 2, 3] },
]

type VariantId = 'attn-stride' | 'score-elements'
const isVariant = (id: string): id is VariantId => VARIANTS.some((variant) => variant.id === id)

type Direction = 'to-heads' | 'to-tokens'

interface AttnScene {
  readonly seq: number
  readonly heads: number
  readonly kvHeads: number
  readonly headDim: number
  readonly dir: Direction
  readonly dim: 1 | 2
}

const HEADS = [8, 12, 16, 20, 24, 28, 32] as const
const HEAD_DIMS = [32, 48, 64, 80, 96, 112, 128, 160, 192, 256] as const
const GROUPS = [2, 4] as const

function drawScene(variant: VariantId, level: Level, seed: number, purpose: string): AttnScene {
  const rng = itemRng(FAMILY, variant, level, seed, purpose)
  const seq = between(rng, 4, 15)
  const heads = oneOf(rng, HEADS)
  const kvHeads = Math.max(2, heads / oneOf(rng, GROUPS))
  const headDim = oneOf(rng, HEAD_DIMS)
  const dir: Direction = level <= 1 ? 'to-heads' : oneOf(rng, ['to-heads', 'to-tokens'] as const)
  const dim: 1 | 2 = oneOf(rng, [1, 2] as const)
  return { seq, heads, kvHeads, headDim, dir, dim }
}

function stridesOfScene(s: AttnScene): readonly number[] {
  if (s.dir === 'to-heads') {
    const start = contiguousView([1, s.seq, s.heads * s.headDim])
    const viewed = applyOp(start, { op: 'view', shape: [1, s.seq, s.heads, s.headDim] })
    if ('error' in viewed) throw new RangeError(`${FAMILY}: view failed`)
    const swapped = applyOp(viewed.view, { op: 'transpose', a: 1, b: 2 })
    if ('error' in swapped) throw new RangeError(`${FAMILY}: transpose failed`)
    return swapped.view.strides
  }
  const start = contiguousView([1, s.heads, s.seq, s.headDim])
  const swapped = applyOp(start, { op: 'transpose', a: 1, b: 2 })
  if ('error' in swapped) throw new RangeError(`${FAMILY}: transpose failed`)
  return swapped.view.strides
}

function answerOf(variant: VariantId, s: AttnScene): number {
  return variant === 'attn-stride' ? stridesOfScene(s)[s.dim] : s.heads * s.seq * s.seq
}

function stepsOf(variant: VariantId, s: AttnScene): Step[] {
  if (variant === 'attn-stride') {
    const strides = stridesOfScene(s)
    const key = strides[s.dim]
    const before =
      s.dir === 'to-heads'
        ? `(${s.seq * s.heads * s.headDim}, ${s.heads * s.headDim}, ${s.headDim}, 1)`
        : `(${s.heads * s.seq * s.headDim}, ${s.seq * s.headDim}, ${s.headDim}, 1)`
    return [
      { text: rich('A transpose swaps the sizes and strides of the two named dimensions without copying the buffer.') },
      {
        text: rich(
          'Before ',
          code('transpose(1, 2)'),
          ', the contiguous strides are ',
          code(before),
          '. Swapping those two dimensions gives ',
          code(`(${strides.join(', ')})`),
          ', so dimension ',
          num(s.dim),
          ' has stride ',
          derived(key, ELEMENTS),
          '.',
        ),
        result: derived(key, ELEMENTS),
      },
    ]
  }
  const total = s.heads * s.seq * s.seq
  return [
    { text: rich('Each query head compares every token in the prompt against every token, producing one square matrix of scores per query head.') },
    {
      text: rich(
        'With ',
        num(s.heads, { unit: 'heads' }),
        ' and ',
        num(s.seq, { unit: 'tokens' }),
        ', the score tensor has shape ',
        code(`(1, ${s.heads}, ${s.seq}, ${s.seq})`),
        ', which is ',
        num(s.heads),
        ' × ',
        num(s.seq),
        ' × ',
        num(s.seq),
        ' = ',
        derived(total, 'scores'),
        '.',
      ),
      result: derived(total, 'scores'),
    },
  ]
}

function sceneOfItem(item: Pick<Item, 'params'>): AttnScene {
  const { seq, heads, kvHeads, headDim, dir, dim } = item.params
  if (
    typeof seq !== 'number' ||
    typeof heads !== 'number' ||
    typeof kvHeads !== 'number' ||
    typeof headDim !== 'number' ||
    (dir !== 'to-heads' && dir !== 'to-tokens') ||
    (dim !== 1 && dim !== 2)
  ) {
    throw new TypeError(`${FAMILY}: malformed params`)
  }
  return { seq, heads, kvHeads, headDim, dir, dim }
}

const DIAGNOSE: DiagnosisRule = (item, value) => {
  const s = sceneOfItem(item)
  if (item.variant === 'attn-stride') {
    const strides = stridesOfScene(s)
    const otherDim = s.dim === 1 ? 2 : 1
    if (value === strides[otherDim]) {
      return { id: `${FAMILY}.unswapped`, message: rich('That is the stride before transpose(1, 2) swapped dimensions 1 and 2.') }
    }
    return null
  }
  if (value === s.kvHeads * s.seq * s.seq) {
    return { id: `${FAMILY}.kv-heads`, message: rich('That uses key-value heads. After repeat_kv, every query head has its own score matrix.') }
  }
  if (value === s.heads * s.seq * s.headDim) {
    return { id: `${FAMILY}.head-dim`, message: rich('That is the size of Q, not Q × K^T. The dot product contracts head_dim away, leaving seq × seq per head.') }
  }
  return null
}

function build(spec: VariantSpec, level: Level, seed: number): Item {
  const gen = { id: FAMILY, version: VERSION }
  const variant = spec.id as VariantId
  const s = drawScene(variant, level, seed, 'scene')
  const key = answerOf(variant, s)
  const stem =
    variant === 'attn-stride'
      ? s.dir === 'to-heads'
        ? rich(
            'A contiguous query projection of shape ',
            code(`(1, ${s.seq}, ${s.heads * s.headDim})`),
            ' is viewed as ',
            code(`(1, ${s.seq}, ${s.heads}, ${s.headDim})`),
            ' and then ',
            code('transpose(1, 2)'),
            ' puts heads before tokens. What is the stride of dimension ',
            num(s.dim),
            '?',
          )
        : rich(
            'A contiguous attention output of shape ',
            code(`(1, ${s.heads}, ${s.seq}, ${s.headDim})`),
            ' runs ',
            code('transpose(1, 2)'),
            ' to put tokens before heads. What is the stride of dimension ',
            num(s.dim),
            '?',
          )
      : rich(
          'One decoder layer runs a single prompt of ',
          num(s.seq, { unit: 'tokens' }),
          ' with ',
          num(s.heads, { unit: 'heads' }),
          ' for queries, ',
          num(s.kvHeads, { unit: 'heads' }),
          ' for keys and values, and head size ',
          num(s.headDim),
          '. How many attention score entries does ',
          code('Q @ K^T'),
          ' produce before softmax?',
        )
  return finishItem(gen, {
    variant: spec.id,
    level,
    seed,
    kcs: spec.kcs,
    givens: [],
    params: { seq: s.seq, heads: s.heads, kvHeads: s.kvHeads, headDim: s.headDim, dir: s.dir, dim: s.dim },
    stem,
    worked: workedPart(level, stepsOf(variant, s), (attempt) => {
      const other = drawScene(variant, level, seed, `example-${attempt}`)
      return answerOf(variant, other) === key ? null : stepsOf(variant, other)
    }),
    answer: {
      kind: 'numeric',
      label: variant === 'attn-stride' ? `stride of dimension ${s.dim}` : 'attention score entries',
      unit: variant === 'attn-stride' ? ELEMENTS : 'scores',
      truth: key,
      tolerance: EXACT,
    },
  })
}

const FAMILY_SHAPE = { id: FAMILY, variants: VARIANTS } as const

export const decoderForward: Gen = {
  id: FAMILY,
  version: VERSION,
  title: 'Shapes and strides in a decoder layer',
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
