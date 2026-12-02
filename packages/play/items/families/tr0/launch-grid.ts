/**
 * `tr0.launch-grid`: two-axis vocabulary launch arithmetic for engine Triton kernels (as in vLLM MRV2's temperature kernel; TR0
 * lesson 5; KC `tr0.triton-program-model`).
 *
 * Plan (W2b-T132):
 *   - `vocab-blocks`: given `tokens` along grid axis 0 and `vocab` covered by blocks of `block` lanes along grid axis 1, compute the
 *     total number of programs launched (`tokens * cdiv(vocab, block)`). Numeric, exact.
 *   - `vocab-masked`: given `tokens`, `vocab`, and `block`, compute the total number of masked lanes across the launch
 *     (`tokens * (cdiv(vocab, block) * block - vocab)`). Numeric, exact.
 *
 * Every first step of `solution` states the rule alone (no scene figure, no key), so level 1 part-worked never leaks the answer.
 * Pure TypeScript: no DOM, no clock, no entropy.
 */
import { between } from '@es/sim/core'
import { cdiv } from '@es/sim/tensor'
import { finishItem, itemRng, resolveVariant } from '../../draw'
import { gradeNumeric } from '../../grade'
import type { DiagnosisRule } from '../../grade'
import { code, num, rich } from '../../rich'
import type { Gen, Item, Level, Step, VariantSpec } from '../../types'
import { derived, EXACT, oneOf, workedPart } from './kit'

const FAMILY = 'tr0.launch-grid'
const VERSION = 1
const KC = 'tr0.triton-program-model'

const VARIANTS: readonly VariantSpec[] = [
  { id: 'vocab-blocks', title: 'Programs of a token-by-vocabulary launch', kcs: [KC], levels: [0, 1, 2, 3] },
  { id: 'vocab-masked', title: 'Masked lanes of a token-by-vocabulary launch', kcs: [KC], levels: [0, 1, 2, 3] },
]

type VariantId = 'vocab-blocks' | 'vocab-masked'
const isVariant = (id: string): id is VariantId => VARIANTS.some((variant) => variant.id === id)

interface GridScene {
  readonly tokens: number
  readonly vocab: number
  readonly block: number
}

const BLOCKS = [1024, 2048, 4096, 8192] as const

function drawScene(variant: VariantId, level: Level, seed: number, purpose: string): GridScene {
  const rng = itemRng(FAMILY, variant, level, seed, purpose)
  const block = oneOf(rng, BLOCKS)
  const fullBlocks = between(rng, 4, 22)
  const rem = between(rng, 1, block - 1)
  const vocab = fullBlocks * block + rem
  const tokens = level <= 1 ? between(rng, 2, 12) : between(rng, 3, 24)
  return { tokens, vocab, block }
}

function answerOf(variant: VariantId, s: GridScene): number {
  const blocksPerToken = cdiv(s.vocab, s.block)
  if (variant === 'vocab-blocks') return s.tokens * blocksPerToken
  return s.tokens * (blocksPerToken * s.block - s.vocab)
}

function stepsOf(variant: VariantId, s: GridScene): Step[] {
  const blocksPerToken = cdiv(s.vocab, s.block)
  if (variant === 'vocab-blocks') {
    const total = s.tokens * blocksPerToken
    return [
      { text: rich('A two-axis launch multiplies the programs along the token axis by the ceiling division of vocabulary size over BLOCK.') },
      {
        text: rich(
          code(`cdiv(${s.vocab}, ${s.block})`),
          ' = ',
          num(blocksPerToken, { unit: 'programs' }),
          ' per token; across ',
          num(s.tokens, { unit: 'tokens' }),
          ' that is ',
          num(s.tokens),
          ' × ',
          num(blocksPerToken),
          ' = ',
          derived(total, 'programs'),
          '.',
        ),
        result: derived(total, 'programs'),
      },
    ]
  }
  const perTokenMasked = blocksPerToken * s.block - s.vocab
  const total = s.tokens * perTokenMasked
  return [
    { text: rich('Each token rounds its vocabulary up to a whole number of blocks, so the masked lanes per token are the extra lanes in its last block, multiplied by the number of tokens.') },
    {
      text: rich(
        'Each token launches ',
        num(blocksPerToken),
        ' × ',
        num(s.block),
        ' = ',
        num(blocksPerToken * s.block, { unit: 'lanes' }),
        ', masking ',
        num(perTokenMasked, { unit: 'lanes' }),
        ' per token; across ',
        num(s.tokens, { unit: 'tokens' }),
        ' that is ',
        derived(total, 'lanes'),
        '.',
      ),
      result: derived(total, 'lanes'),
    },
  ]
}

function sceneOfItem(item: Pick<Item, 'params'>): GridScene {
  const { tokens, vocab, block } = item.params
  if (typeof tokens !== 'number' || typeof vocab !== 'number' || typeof block !== 'number') {
    throw new TypeError(`${FAMILY}: malformed params`)
  }
  return { tokens, vocab, block }
}

const DIAGNOSE: DiagnosisRule = (item, value) => {
  const s = sceneOfItem(item)
  const blocksPerToken = cdiv(s.vocab, s.block)
  if (item.variant === 'vocab-blocks') {
    if (value === blocksPerToken) {
      return { id: `${FAMILY}.one-token`, message: rich('That is the blocks for one token. Multiply by the number of tokens on the first grid axis.') }
    }
    if (value === s.tokens * Math.floor(s.vocab / s.block)) {
      return { id: `${FAMILY}.rounded-down`, message: rich('That rounds down. The remainder of the vocabulary needs one more block per token.') }
    }
    return null
  }
  const perTokenMasked = blocksPerToken * s.block - s.vocab
  if (value === perTokenMasked) {
    return { id: `${FAMILY}.one-token-masked`, message: rich('That is the masked lanes for one token. Multiply by the number of tokens in the batch.') }
  }
  if (value === s.tokens * (s.vocab % s.block)) {
    return { id: `${FAMILY}.active-in-last`, message: rich('That counts the active lanes in the last block instead of the masked lanes past the vocabulary.') }
  }
  return null
}

function build(spec: VariantSpec, level: Level, seed: number): Item {
  const gen = { id: FAMILY, version: VERSION }
  const variant = spec.id as VariantId
  const s = drawScene(variant, level, seed, 'scene')
  const key = answerOf(variant, s)
  const stem =
    variant === 'vocab-blocks'
      ? rich(
          'A temperature kernel launches a two-axis grid: one axis for ',
          num(s.tokens, { unit: 'tokens' }),
          ' and one axis covering a vocabulary of ',
          num(s.vocab, { unit: 'entries' }),
          ' with BLOCK ',
          num(s.block, { unit: 'lanes' }),
          '. How many programs does the launch start in all?',
        )
      : rich(
          'A temperature kernel launches a two-axis grid: one axis for ',
          num(s.tokens, { unit: 'tokens' }),
          ' and one axis covering a vocabulary of ',
          num(s.vocab, { unit: 'entries' }),
          ' with BLOCK ',
          num(s.block, { unit: 'lanes' }),
          '. Every lane past the vocabulary end is masked. How many lanes are masked across the whole launch?',
        )
  return finishItem(gen, {
    variant: spec.id,
    level,
    seed,
    kcs: spec.kcs,
    givens: [],
    params: { tokens: s.tokens, vocab: s.vocab, block: s.block },
    stem,
    worked: workedPart(level, stepsOf(variant, s), (attempt) => {
      const other = drawScene(variant, level, seed, `example-${attempt}`)
      return answerOf(variant, other) === key ? null : stepsOf(variant, other)
    }),
    answer: {
      kind: 'numeric',
      label: variant === 'vocab-blocks' ? 'programs launched' : 'masked lanes',
      unit: variant === 'vocab-blocks' ? 'programs' : 'lanes',
      truth: key,
      tolerance: EXACT,
    },
  })
}

const FAMILY_SHAPE = { id: FAMILY, variants: VARIANTS } as const

export const launchGrid: Gen = {
  id: FAMILY,
  version: VERSION,
  title: 'Launch grid of a vocabulary kernel',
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
