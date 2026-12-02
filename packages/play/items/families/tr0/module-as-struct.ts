/**
 * `tr0.module-as-struct`: mapping a model configuration and a checkpoint's dot-path tensor names onto the dimensions of an `nn.Module`
 * tree (TR0 lesson 3; KC `tr0.module-as-struct`).
 *
 * Plan (W2b-T131):
 *   - `proj-rows`: given a model config (`hidden_size`, `num_attention_heads`, `num_key_value_heads`, `head_dim`, `intermediate_size`)
 *     where `num_attention_heads * head_dim !== hidden_size` (as in Qwen3-0.6B), ask for the output row count of one projection weight
 *     (`q_proj`, `k_proj`, `v_proj`, `o_proj`, `gate_proj`, or `down_proj`). Numeric, exact.
 *   - `state-key`: given a checkpoint dot-path such as `model.layers.3.self_attn.k_proj.weight` or `model.layers.5.mlp.up_proj.weight`
 *     and the model config, ask for the total element count (`out_rows * in_cols`, or `hidden_size` for `input_layernorm.weight`) of
 *     that tensor. Numeric, exact.
 *
 * Every first step of `solution` states the rule alone (no scene figure, no key), so level 1 part-worked never leaks the answer.
 * Pure TypeScript: no DOM, no clock, no entropy.
 */
import { between } from '@es/sim/core'
import { finishItem, itemRng, resolveVariant } from '../../draw'
import { gradeNumeric } from '../../grade'
import type { DiagnosisRule } from '../../grade'
import { code, num, rich } from '../../rich'
import type { Gen, Item, Level, Step, VariantSpec } from '../../types'
import { derived, EXACT, oneOf, workedPart } from './kit'

const FAMILY = 'tr0.module-as-struct'
const VERSION = 1
const KC = 'tr0.module-as-struct'

const VARIANTS: readonly VariantSpec[] = [
  { id: 'proj-rows', title: 'Output rows of a projection weight', kcs: [KC], levels: [0, 1, 2, 3] },
  { id: 'state-key', title: 'Elements of a checkpoint tensor', kcs: [KC], levels: [0, 1, 2, 3] },
]

type VariantId = 'proj-rows' | 'state-key'
const isVariant = (id: string): id is VariantId => VARIANTS.some((variant) => variant.id === id)

type ProjName = 'q_proj' | 'k_proj' | 'v_proj' | 'o_proj' | 'gate_proj' | 'down_proj'
type TensorKey = 'q_proj' | 'k_proj' | 'o_proj' | 'gate_proj' | 'down_proj' | 'input_layernorm'

interface Config {
  readonly hidden: number
  readonly heads: number
  readonly kvHeads: number
  readonly headDim: number
  readonly intermediate: number
  readonly layer: number
  readonly target: ProjName | TensorKey
}

const HIDDENS = [384, 512, 640, 768, 896, 1024, 1280, 1536, 1792, 2048, 2560, 3072] as const
const HEADS = [8, 12, 16, 20, 24, 28, 32] as const
const HEAD_DIMS = [32, 48, 64, 80, 96, 112, 128, 160, 192] as const
const GROUPS = [2, 4] as const
const INTERMEDIATE_MULTS = [2, 3, 4] as const
const PROJS: readonly ProjName[] = ['q_proj', 'k_proj', 'v_proj', 'o_proj', 'gate_proj', 'down_proj']
const KEYS: readonly TensorKey[] = ['q_proj', 'k_proj', 'o_proj', 'gate_proj', 'down_proj', 'input_layernorm']

function drawConfig(variant: VariantId, level: Level, seed: number, purpose: string): Config {
  const rng = itemRng(FAMILY, variant, level, seed, purpose)
  const headDim = oneOf(rng, HEAD_DIMS)
  const heads = oneOf(rng, HEADS)
  const group = oneOf(rng, GROUPS)
  const kvHeads = Math.max(2, heads / group)
  // Pick a hidden_size distinct from heads * headDim (like Qwen3-0.6B: 1024 vs 16 * 128 = 2048) so the two formulas do not coincide.
  const qWidth = heads * headDim
  const hiddenChoices = HIDDENS.filter((h) => h !== qWidth && h !== kvHeads * headDim)
  const hidden = oneOf(rng, hiddenChoices.length > 0 ? hiddenChoices : HIDDENS)
  const intermediate = hidden * oneOf(rng, INTERMEDIATE_MULTS)
  const layer = between(rng, 0, 27)
  const target = variant === 'proj-rows' ? oneOf(rng, PROJS) : oneOf(rng, KEYS)
  return { hidden, heads, kvHeads, headDim, intermediate, layer, target }
}

function projDims(c: Config, name: ProjName | TensorKey): { rows: number; cols: number; path: string; rule: string } {
  const pre = `model.layers.${c.layer}`
  switch (name) {
    case 'q_proj':
      return { rows: c.heads * c.headDim, cols: c.hidden, path: `${pre}.self_attn.q_proj.weight`, rule: 'The query projection outputs one head vector for each query head, so its output rows are heads times head size, and its input columns are the hidden size.' }
    case 'k_proj':
      return { rows: c.kvHeads * c.headDim, cols: c.hidden, path: `${pre}.self_attn.k_proj.weight`, rule: 'The key projection outputs one head vector for each key-value head, so its output rows are key-value heads times head size, and its input columns are the hidden size.' }
    case 'v_proj':
      return { rows: c.kvHeads * c.headDim, cols: c.hidden, path: `${pre}.self_attn.v_proj.weight`, rule: 'The value projection outputs one head vector for each key-value head, so its output rows are key-value heads times head size, and its input columns are the hidden size.' }
    case 'o_proj':
      return { rows: c.hidden, cols: c.heads * c.headDim, path: `${pre}.self_attn.o_proj.weight`, rule: 'The output projection maps concatenated query heads back to the residual stream, so its output rows are the hidden size and its input columns are heads times head size.' }
    case 'gate_proj':
      return { rows: c.intermediate, cols: c.hidden, path: `${pre}.mlp.gate_proj.weight`, rule: 'The MLP gate projection expands from the hidden size to the intermediate width, so its output rows are the intermediate size and its input columns are the hidden size.' }
    case 'down_proj':
      return { rows: c.hidden, cols: c.intermediate, path: `${pre}.mlp.down_proj.weight`, rule: 'The MLP down projection maps from the intermediate width back to the residual stream, so its output rows are the hidden size and its input columns are the intermediate size.' }
    case 'input_layernorm':
      return { rows: c.hidden, cols: 1, path: `${pre}.input_layernorm.weight`, rule: 'An RMSNorm weight holds one scale factor per channel of the residual vector, so its length is the hidden size.' }
  }
}

function answerOf(variant: VariantId, c: Config): number {
  const dims = projDims(c, c.target)
  return variant === 'proj-rows' ? dims.rows : dims.rows * dims.cols
}

function stepsOf(variant: VariantId, c: Config): Step[] {
  const dims = projDims(c, c.target)
  if (variant === 'proj-rows') {
    const formula =
      c.target === 'q_proj'
        ? rich(num(c.heads, { unit: 'heads' }), ' × ', num(c.headDim, { unit: 'elements' }), ' = ', derived(dims.rows, 'rows'), '.')
        : c.target === 'k_proj' || c.target === 'v_proj'
          ? rich(num(c.kvHeads, { unit: 'heads' }), ' × ', num(c.headDim, { unit: 'elements' }), ' = ', derived(dims.rows, 'rows'), '.')
          : c.target === 'gate_proj'
            ? rich('The intermediate width is ', derived(dims.rows, 'rows'), '.')
            : rich('The residual hidden size is ', derived(dims.rows, 'rows'), '.')
    return [
      { text: rich(dims.rule) },
      { text: rich('For ', code(dims.path), ': ', ...formula), result: derived(dims.rows, 'rows') },
    ]
  }
  const total = dims.rows * dims.cols
  return [
    { text: rich(dims.rule) },
    {
      text:
        c.target === 'input_layernorm'
          ? rich('For ', code(dims.path), ', the one-dimensional weight has ', derived(total, 'elements'), '.')
          : rich('For ', code(dims.path), ', shape is (', num(dims.rows, { unit: 'rows' }), ', ', num(dims.cols, { unit: 'columns' }), '), so ', num(dims.rows), ' × ', num(dims.cols), ' = ', derived(total, 'elements'), '.'),
      result: derived(total, 'elements'),
    },
  ]
}

function configOfItem(item: Pick<Item, 'params'>): Config {
  const { hidden, heads, kvHeads, headDim, intermediate, layer, target } = item.params
  if (
    typeof hidden !== 'number' ||
    typeof heads !== 'number' ||
    typeof kvHeads !== 'number' ||
    typeof headDim !== 'number' ||
    typeof intermediate !== 'number' ||
    typeof layer !== 'number' ||
    typeof target !== 'string'
  ) {
    throw new TypeError(`${FAMILY}: malformed params`)
  }
  return { hidden, heads, kvHeads, headDim, intermediate, layer, target: target as ProjName | TensorKey }
}

const DIAGNOSE: DiagnosisRule = (item, value) => {
  const c = configOfItem(item)
  if (item.variant === 'proj-rows') {
    if (c.target === 'q_proj' && value === c.hidden) {
      return { id: `${FAMILY}.hidden-for-q`, message: rich('That is hidden_size. Here query width is heads × head_dim, not hidden_size.') }
    }
    if ((c.target === 'k_proj' || c.target === 'v_proj') && value === c.heads * c.headDim) {
      return { id: `${FAMILY}.q-for-kv`, message: rich('That uses query heads instead of key-value heads. Grouped-query attention projects only num_key_value_heads × head_dim.') }
    }
    if (c.target === 'o_proj' && value === c.heads * c.headDim) {
      return { id: `${FAMILY}.in-for-out`, message: rich('That is the input width of o_proj. Its output returns to hidden_size so the residual can be added.') }
    }
    if (c.target === 'down_proj' && value === c.intermediate) {
      return { id: `${FAMILY}.inter-for-down`, message: rich('That is the input width of down_proj. Down projection maps back to hidden_size.') }
    }
    return null
  }
  if (c.target === 'q_proj' && value === c.hidden * c.hidden) {
    return { id: `${FAMILY}.hidden-sq`, message: rich('That assumes q_proj is hidden_size × hidden_size. Its output rows are heads × head_dim.') }
  }
  if (c.target === 'k_proj' && value === c.heads * c.headDim * c.hidden) {
    return { id: `${FAMILY}.q-elems-for-k`, message: rich('That counts query heads instead of key-value heads for k_proj.') }
  }
  return null
}

function build(spec: VariantSpec, level: Level, seed: number): Item {
  const gen = { id: FAMILY, version: VERSION }
  const variant = spec.id as VariantId
  const c = drawConfig(variant, level, seed, 'scene')
  const dims = projDims(c, c.target)
  const key = answerOf(variant, c)
  const unit = variant === 'proj-rows' ? 'rows' : 'elements'
  const stem =
    variant === 'proj-rows'
      ? rich(
          'A decoder model has hidden size ',
          num(c.hidden),
          ', ',
          num(c.heads, { unit: 'heads' }),
          ' for queries, ',
          num(c.kvHeads, { unit: 'heads' }),
          ' for keys and values, head size ',
          num(c.headDim),
          ', and MLP intermediate size ',
          num(c.intermediate),
          '. How many output rows does ',
          code(dims.path),
          ' have?',
        )
      : rich(
          'A decoder model has hidden size ',
          num(c.hidden),
          ', ',
          num(c.heads, { unit: 'heads' }),
          ' for queries, ',
          num(c.kvHeads, { unit: 'heads' }),
          ' for keys and values, head size ',
          num(c.headDim),
          ', and MLP intermediate size ',
          num(c.intermediate),
          '. How many elements are in the checkpoint tensor ',
          code(dims.path),
          '?',
        )
  return finishItem(gen, {
    variant: spec.id,
    level,
    seed,
    kcs: spec.kcs,
    givens: [],
    params: { hidden: c.hidden, heads: c.heads, kvHeads: c.kvHeads, headDim: c.headDim, intermediate: c.intermediate, layer: c.layer, target: c.target },
    stem,
    worked: workedPart(level, stepsOf(variant, c), (attempt) => {
      const other = drawConfig(variant, level, seed, `example-${attempt}`)
      return answerOf(variant, other) === key ? null : stepsOf(variant, other)
    }),
    answer: {
      kind: 'numeric',
      label: variant === 'proj-rows' ? 'output rows' : 'elements in the tensor',
      unit,
      truth: key,
      tolerance: EXACT,
    },
  })
}

const FAMILY_SHAPE = { id: FAMILY, variants: VARIANTS } as const

export const moduleAsStruct: Gen = {
  id: FAMILY,
  version: VERSION,
  title: 'Module weights and checkpoint names',
  kcs: [KC],
  variants: VARIANTS,
  make(seed, level, variant) {
    return build(resolveVariant(FAMILY_SHAPE, seed, level, variant), level, seed)
  },
  band: () => true,
  grade: (item, response) => gradeNumeric(item, response, [DIAGNOSE]),
  solution(item) {
    if (!isVariant(item.variant)) throw new RangeError(`${FAMILY} has no variant "${item.variant}"`)
    return stepsOf(item.variant, configOfItem(item))
  },
}
