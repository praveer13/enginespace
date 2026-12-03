/**
 * The families' faces (ARCHITECTURE §8.2, D-059): every family of the registry (registry.ts), in its order, as a page shows it and plans
 * with it before its code is loaded. Today composes a prep from these, and a lesson's item block shows its waiting ticket from one; the
 * code that makes, bands and grades an item loads when one is drawn (src/items/families.ts). A family is about 3.4 KB of gzip, most of
 * it its words (D-056), and a page that imported the registry carried every family's code whether or not it drew an item.
 *
 * Each face is the family's own fields, written out, because a face that imported its family would bring the family's code with it.
 * tests/items/catalog.test.ts holds this list to the registry, field for field and in order, and prints the face of a family that is
 * missing here. Data only: no DOM, no clock and no entropy, like the rest of packages/play.
 */
import type { GenFace } from './types'

export const CATALOG: readonly GenFace[] = [
  {
    id: 'tr0.decoder-forward',
    version: 1,
    title: 'Shapes and strides in a decoder layer',
    kcs: ['tr0.decoder-forward'],
    variants: [
      { id: 'attn-stride', title: 'Stride after an attention transpose', kcs: ['tr0.decoder-forward'], levels: [0, 1, 2, 3] },
      { id: 'score-elements', title: 'Attention score entries in one layer', kcs: ['tr0.decoder-forward'], levels: [0, 1, 2, 3] },
    ],
  },
  {
    id: 'tr0.find-the-sync',
    version: 1,
    title: 'The calls that wait for the GPU',
    kcs: ['tr0.hidden-syncs'],
    variants: [
      { id: 'which-line', title: 'The line that waits for the GPU', kcs: ['tr0.hidden-syncs'], levels: [0, 1, 2, 3] },
      { id: 'count', title: 'How often a loop waits for the GPU', kcs: ['tr0.hidden-syncs'], levels: [0, 1, 2, 3] },
    ],
  },
  {
    id: 'tr0.grid-cover',
    version: 1,
    title: 'The grid of a Triton launch',
    kcs: ['tr0.triton-program-model', 'tr0.triton-masks'],
    variants: [
      { id: 'which-program', title: 'The program that covers an element', kcs: ['tr0.triton-program-model', 'tr0.triton-masks'], levels: [0, 1, 2, 3] },
      { id: 'programs', title: 'The programs of a launch', kcs: ['tr0.triton-program-model'], levels: [0, 1, 2, 3] },
      { id: 'masked', title: 'The lanes of a launch that are masked', kcs: ['tr0.triton-masks'], levels: [0, 1, 2, 3] },
    ],
  },
  {
    id: 'tr0.kv-cache-contract',
    version: 1,
    title: 'Positions and masks with a KV cache',
    kcs: ['tr0.kv-cache-contract'],
    variants: [
      { id: 'rope-pos', title: 'Rotary position with a KV cache', kcs: ['tr0.kv-cache-contract'], levels: [0, 1, 2, 3] },
      { id: 'mask-cells', title: 'Entries of the causal mask with a KV cache', kcs: ['tr0.kv-cache-contract'], levels: [0, 1, 2, 3] },
    ],
  },
  {
    id: 'tr0.launch-grid',
    version: 1,
    title: 'Launch grid of a vocabulary kernel',
    kcs: ['tr0.triton-program-model'],
    variants: [
      { id: 'vocab-blocks', title: 'Programs of a token-by-vocabulary launch', kcs: ['tr0.triton-program-model'], levels: [0, 1, 2, 3] },
      { id: 'vocab-masked', title: 'Masked lanes of a token-by-vocabulary launch', kcs: ['tr0.triton-program-model'], levels: [0, 1, 2, 3] },
    ],
  },
  {
    id: 'tr0.merged-projection',
    version: 1,
    title: 'Merged projections in engine code',
    kcs: ['tr0.decoder-forward'],
    variants: [
      { id: 'qkv-rows', title: 'Output rows of a merged QKV projection', kcs: ['tr0.decoder-forward'], levels: [0, 1, 2, 3] },
      { id: 'gate-up-rows', title: 'Output rows of a merged gate-up projection', kcs: ['tr0.decoder-forward'], levels: [0, 1, 2, 3] },
    ],
  },
  {
    id: 'tr0.module-as-struct',
    version: 1,
    title: 'Module weights and checkpoint names',
    kcs: ['tr0.module-as-struct'],
    variants: [
      { id: 'proj-rows', title: 'Output rows of a projection weight', kcs: ['tr0.module-as-struct'], levels: [0, 1, 2, 3] },
      { id: 'state-key', title: 'Elements of a checkpoint tensor', kcs: ['tr0.module-as-struct'], levels: [0, 1, 2, 3] },
    ],
  },
  {
    id: 'tr0.strides-of',
    version: 1,
    title: 'The strides of a view',
    kcs: ['tr0.tensor-metadata', 'tr0.broadcast-stride-zero'],
    variants: [
      { id: 'after-op', title: 'The stride of a dimension after a view', kcs: ['tr0.tensor-metadata'], levels: [0, 1, 2, 3] },
      { id: 'expand', title: 'The stride of a dimension after an expand', kcs: ['tr0.tensor-metadata', 'tr0.broadcast-stride-zero'], levels: [0, 1, 2, 3] },
      { id: 'attention', title: "The strides of an attention layer's reshapes", kcs: ['tr0.tensor-metadata'], levels: [2, 3] },
    ],
  },
  {
    id: 'tr0.view-or-copy',
    version: 1,
    title: 'View, copy or error',
    kcs: ['tr0.view-vs-copy'],
    variants: [
      { id: 'last-call', title: 'What the last call of a chain does', kcs: ['tr0.view-vs-copy'], levels: [0, 1, 2, 3] },
      { id: 'moved', title: 'The elements a chain of calls moves', kcs: ['tr0.view-vs-copy'], levels: [0, 1, 2, 3] },
    ],
  },
  {
    id: 'tr1.request-state',
    version: 1,
    title: 'The states of a request',
    kcs: ['tr1.request-states', 'tr1.abort-path'],
    variants: [
      { id: 'next', title: 'The status after an event', kcs: ['tr1.request-states'], levels: [0, 1, 2, 3] },
      { id: 'moves', title: 'What moves a request on', kcs: ['tr1.request-states'], levels: [1, 2] },
      { id: 'count', title: 'Which statuses are finished', kcs: ['tr1.request-states'], levels: [2, 3] },
      { id: 'abort', title: 'The status after an abort', kcs: ['tr1.request-states', 'tr1.abort-path'], levels: [1, 2] },
    ],
  },
  {
    id: 'tr1.step-budget',
    version: 1,
    title: 'One step, two schedulers',
    kcs: ['tr1.phases-vs-one-budget'],
    variants: [
      { id: 'step', title: 'The tokens the next step runs', kcs: ['tr1.phases-vs-one-budget'], levels: [0, 1, 2, 3] },
      { id: 'holds', title: 'What the next step holds', kcs: ['tr1.phases-vs-one-budget'], levels: [0, 1, 2] },
      { id: 'left', title: 'The tokens still waiting after a step', kcs: ['tr1.phases-vs-one-budget'], levels: [2, 3] },
    ],
  },
  {
    id: 'tr1.what-moved',
    version: 1,
    title: 'What moved since the post',
    kcs: ['tr1.read-at-the-pin'],
    variants: [
      { id: 'box', title: 'What became of a box of the post', kcs: ['tr1.read-at-the-pin'], levels: [0, 1, 2, 3] },
      { id: 'statement', title: 'Whether a statement of the post still holds', kcs: ['tr1.read-at-the-pin'], levels: [0, 1, 2, 3] },
    ],
  },
  {
    id: 'tr1.where-does-it-run',
    version: 1,
    title: 'Where a stage runs',
    kcs: ['tr1.sglang-lifecycle', 'tr1.vllm-lifecycle', 'tr1.abort-path'],
    variants: [
      { id: 'sglang', title: "Where a stage of Mini-SGLang's or SGLang's path runs", kcs: ['tr1.sglang-lifecycle'], levels: [0, 1, 2, 3] },
      { id: 'vllm', title: "Where a stage of vLLM's path runs", kcs: ['tr1.vllm-lifecycle'], levels: [0, 1, 2, 3] },
      { id: 'abort', title: "Where a stage of an abort's path runs", kcs: ['tr1.abort-path'], levels: [0, 1, 2, 3] },
    ],
  },
  {
    id: 'tr1.which-mechanism',
    version: 1,
    title: 'Which mechanism joins a stage',
    kcs: ['tr1.five-mechanisms', 'tr1.sglang-lifecycle', 'tr1.vllm-lifecycle'],
    variants: [
      { id: 'nano', title: "A stage of nano-vllm's path", kcs: ['tr1.five-mechanisms'], levels: [0, 1, 2, 3] },
      { id: 'sglang', title: "A stage of Mini-SGLang's or SGLang's path", kcs: ['tr1.five-mechanisms', 'tr1.sglang-lifecycle'], levels: [0, 1, 2, 3] },
      { id: 'vllm', title: "A stage of vLLM's path", kcs: ['tr1.five-mechanisms', 'tr1.vllm-lifecycle'], levels: [0, 1, 2, 3] },
    ],
  },
  {
    id: 'tr2.bubble-width',
    version: 1,
    title: 'Bubble width',
    kcs: ['tr2.bubble', 'tr2.async-overlap'],
    variants: [
      { id: 'async-off', title: 'The gap with async scheduling off', kcs: ['tr2.bubble'], levels: [0, 1, 2, 3] },
      { id: 'async-on', title: 'The gap with async scheduling on', kcs: ['tr2.async-overlap'], levels: [0, 1, 2, 3] },
      { id: 'close-it', title: 'The smallest change that closes the gap', kcs: ['tr2.bubble', 'tr2.async-overlap'], levels: [2, 3] },
    ],
  },
  {
    id: 'tr2.default-budget',
    version: 1,
    title: 'Defaults that move with the card',
    kcs: ['tr2.gpu-dependent-defaults'],
    variants: [
      { id: 'tier', title: 'The defaults a card starts with', kcs: ['tr2.gpu-dependent-defaults'], levels: [0, 1, 2, 3] },
      { id: 'budget-left', title: 'The budget left for a prompt', kcs: ['tr2.gpu-dependent-defaults'], levels: [0, 1, 2, 3] },
      { id: 'waiting', title: 'The requests still waiting', kcs: ['tr2.gpu-dependent-defaults'], levels: [1, 2, 3] },
    ],
  },
  {
    id: 'tr2.dispatch-key',
    version: 1,
    title: 'Dispatch keys',
    kcs: ['tr2.dispatch-keys'],
    variants: [
      { id: 'which-graph', title: 'Which graph replays a step', kcs: ['tr2.dispatch-keys'], levels: [0, 1, 2, 3] },
      { id: 'captured', title: 'The graphs captured at start-up', kcs: ['tr2.dispatch-keys'], levels: [0, 1, 2, 3] },
      { id: 'fields', title: 'The fields of the key', kcs: ['tr2.dispatch-keys'], levels: [0, 1, 2, 3] },
    ],
  },
  {
    id: 'tr2.graph-hit',
    version: 1,
    title: 'Graph hit',
    kcs: ['tr2.graph-replay'],
    variants: [
      { id: 'hit-or-miss', title: 'What a step launches', kcs: ['tr2.graph-replay'], levels: [0, 1, 2, 3] },
      { id: 'launch-saved', title: 'The launch time a replay saves', kcs: ['tr2.graph-replay'], levels: [0, 1, 2, 3] },
    ],
  },
  {
    id: 'tr2.kv-after-graphs',
    version: 1,
    title: 'The KV cache after the graphs',
    kcs: ['tr2.graph-memory'],
    variants: [
      { id: 'kv-tokens', title: 'The KV cache that is left', kcs: ['tr2.graph-memory'], levels: [0, 1, 2, 3] },
      { id: 'graphs-cost', title: 'What the graphs cost the cache', kcs: ['tr2.graph-memory'], levels: [0, 1, 2, 3] },
      { id: 'share', title: 'The share of the cache the graphs take', kcs: ['tr2.graph-memory'], levels: [1, 2, 3] },
    ],
  },
  {
    id: 'tr2.padding-waste',
    version: 1,
    title: 'Padding waste',
    kcs: ['tr2.capture-padding'],
    variants: [
      { id: 'padded-size', title: 'The size a step pads to', kcs: ['tr2.capture-padding'], levels: [0, 1, 2, 3] },
      { id: 'night-waste', title: 'The padding that a run of steps wastes', kcs: ['tr2.capture-padding'], levels: [0, 1, 2, 3] },
      { id: 'choose-sizes', title: 'Sizes that waste the least', kcs: ['tr2.capture-padding'], levels: [2, 3] },
    ],
  },
  {
    id: 'tr2.preempt-victim',
    version: 1,
    title: 'The victim, and the one budget',
    kcs: ['tr2.one-budget'],
    variants: [
      { id: 'victim', title: 'Which request is preempted', kcs: ['tr2.one-budget'], levels: [0, 1, 2, 3] },
      { id: 'restart', title: 'The tokens a victim computes again', kcs: ['tr2.one-budget'], levels: [1, 2, 3] },
      { id: 'chunk', title: 'The prompt a step takes', kcs: ['tr2.one-budget'], levels: [0, 1, 2, 3] },
    ],
  },
  {
    id: 'tr2.runner-fallback',
    version: 1,
    title: 'The V2 runner, and when it falls back',
    kcs: ['tr2.mrv2-delta'],
    variants: [
      { id: 'which-runner', title: 'Which runner serves a configuration', kcs: ['tr2.mrv2-delta'], levels: [0, 1, 2, 3] },
      { id: 'phase', title: 'The phase a change of MRV2 shortens', kcs: ['tr2.mrv2-delta'], levels: [0, 1, 2, 3] },
      { id: 'saves', title: 'The CPU work MRV2 takes off a step', kcs: ['tr2.mrv2-delta'], levels: [0, 1, 2, 3] },
    ],
  },
  {
    id: 'tr2.step-order',
    version: 1,
    title: 'One step, five calls',
    kcs: ['tr2.step-calls', 'tr2.bubble'],
    variants: [
      { id: 'order', title: 'The order of the calls', kcs: ['tr2.step-calls'], levels: [2, 3] },
      { id: 'role', title: 'What a call does and what it waits for', kcs: ['tr2.step-calls'], levels: [0, 1, 2, 3] },
      { id: 'idle-before', title: "The GPU's idle time before a step", kcs: ['tr2.bubble'], levels: [0, 1, 2, 3] },
    ],
  },
  {
    id: 'tr3.capture-window',
    version: 1,
    title: 'The steps a profiler capture holds',
    kcs: ['tr3.capture-window'],
    variants: [
      { id: 'which-steps', title: 'The steps a capture holds', kcs: ['tr3.capture-window'], levels: [0, 1, 2, 3] },
      { id: 'count', title: 'How many steps a capture holds', kcs: ['tr3.capture-window'], levels: [0, 1, 2, 3] },
      { id: 'done-by-end', title: 'The steps finished when a capture ends', kcs: ['tr3.capture-window'], levels: [0, 1, 2, 3] },
    ],
  },
  {
    id: 'tr3.flat-curve',
    version: 1,
    title: 'A latency that stays flat',
    kcs: ['tr3.flat-curve'],
    variants: [
      { id: 'which-bound', title: 'What limits a step whose latency is tabulated', kcs: ['tr3.flat-curve'], levels: [0, 1, 2, 3] },
      { id: 'factor', title: 'How far the prompt grew while the latency stayed flat', kcs: ['tr3.flat-curve'], levels: [0, 1, 2, 3] },
    ],
  },
  {
    id: 'tr3.floor',
    version: 2,
    title: 'The least time of a decode step',
    kcs: ['tr3.step-floor'],
    variants: [
      { id: 'floor', title: 'The least time of a decode step', kcs: ['tr3.step-floor'], levels: [0, 1, 2, 3] },
      { id: 'kv-part', title: "The KV cache's part of a step's floor", kcs: ['tr3.step-floor'], levels: [0, 1, 2, 3] },
    ],
  },
  {
    id: 'tr3.gap-cause',
    version: 1,
    title: 'What caused a gap between two kernels',
    kcs: ['tr3.gap-cause'],
    variants: [
      { id: 'which-call', title: 'The span that caused a gap', kcs: ['tr3.gap-cause'], levels: [0, 1, 2, 3] },
      { id: 'three-parts', title: 'The three parts of a gap', kcs: ['tr3.gap-cause'], levels: [0, 1, 2, 3] },
    ],
  },
  {
    id: 'tr3.inside-a-graph',
    version: 1,
    title: 'What a trace shows of a graph replay',
    kcs: ['tr3.graph-traces'],
    variants: [
      { id: 'what-shows', title: 'What a trace shows of a graph replay', kcs: ['tr3.graph-traces'], levels: [0, 1, 2, 3] },
      { id: 'kernels', title: 'The kernels a node-level trace shows', kcs: ['tr3.graph-traces'], levels: [0, 1, 2, 3] },
    ],
  },
  {
    id: 'tr3.launch-and-kernel',
    version: 1,
    title: 'A launch call and its kernel',
    kcs: ['tr3.trace-anatomy'],
    variants: [
      { id: 'which-kernel', title: 'The kernel a launch call started', kcs: ['tr3.trace-anatomy'], levels: [0, 1, 2, 3] },
      { id: 'lag', title: 'From a launch call to its kernel', kcs: ['tr3.trace-anatomy'], levels: [0, 1, 2, 3] },
    ],
  },
  {
    id: 'tr3.provider-preflight',
    version: 1,
    title: 'Whether a rented GPU host can take the captures',
    kcs: ['tr3.provider-preflight'],
    variants: [
      { id: 'can-run', title: 'Whether a host passes both checks', kcs: ['tr3.provider-preflight'], levels: [0, 1, 2, 3] },
      { id: 'fails-first', title: 'Which check fails first, and what the capture loses', kcs: ['tr3.provider-preflight'], levels: [0, 1, 2, 3] },
      { id: 'hosts-ok', title: 'How many hosts pass both checks', kcs: ['tr3.provider-preflight'], levels: [0, 1, 2, 3] },
    ],
  },
  {
    id: 'tr3.which-category',
    version: 2,
    title: "The category of a step's time",
    kcs: ['tr3.partition'],
    variants: [
      { id: 'stretch', title: 'The category of one stretch of a step', kcs: ['tr3.partition'], levels: [0, 1, 2, 3] },
      { id: 'window', title: 'How much of a step is one category', kcs: ['tr3.partition'], levels: [0, 1, 2, 3] },
    ],
  },
  {
    id: 'tr5a.blocks-held',
    version: 1,
    title: 'Pages a request holds',
    kcs: ['tr5a.kv-groups', 'tr5a.sliding-free', 'tr5a.state-pages', 'tr5a.page-size-unification'],
    variants: [
      { id: 'sliding', title: 'The pages a sliding group still holds', kcs: ['tr5a.sliding-free'], levels: [0, 1, 2] },
      { id: 'hybrid', title: 'The pages a full group and sliding groups hold', kcs: ['tr5a.kv-groups', 'tr5a.sliding-free'], levels: [0, 1, 2] },
      { id: 'recurrent', title: 'The pages a full group and state groups hold', kcs: ['tr5a.kv-groups', 'tr5a.state-pages'], levels: [0, 1, 2] },
      { id: 'from-layers', title: 'The pages of a model given by its layers', kcs: ['tr5a.page-size-unification'], levels: [0, 1, 3] },
      { id: 'from-state', title: 'The pages of a model with recurrent layers', kcs: ['tr5a.page-size-unification'], levels: [0, 1, 3] },
    ],
  },
  {
    id: 'tr5a.hit-length',
    version: 1,
    title: 'Prefix hit length',
    kcs: ['tr5a.hit-intersection'],
    variants: [
      { id: 'windows', title: 'The hit of a full group and sliding groups', kcs: ['tr5a.hit-intersection'], levels: [0, 1, 2] },
      { id: 'states', title: 'The hit of a full group and state groups', kcs: ['tr5a.hit-intersection'], levels: [0, 1, 2] },
      { id: 'limiter', title: 'The group that limits a hit', kcs: ['tr5a.hit-intersection'], levels: [3] },
    ],
  },
  {
    id: 'tr5a.pages-for-adapter',
    version: 1,
    title: 'Pages for an adapter',
    kcs: ['tr5a.adapter-pages'],
    variants: [
      { id: 'pages', title: 'The pages an adapter takes', kcs: ['tr5a.adapter-pages'], levels: [0, 1, 2, 3] },
      { id: 'to-run', title: 'The pages left after a request runs', kcs: ['tr5a.adapter-pages'], levels: [0, 1, 2, 3] },
      { id: 'free-after', title: 'The pages free after a load or an unload', kcs: ['tr5a.adapter-pages'], levels: [0, 1, 2, 3] },
      { id: 'empty-share', title: "The share of an adapter's pages left empty", kcs: ['tr5a.adapter-pages'], levels: [1, 2, 3] },
    ],
  },
  {
    id: 'tr5a.slots-vs-pages',
    version: 1,
    title: 'Slots against pages',
    kcs: ['tr5a.slots-vs-pages'],
    variants: [
      { id: 'slot-idle', title: 'The share of a slot that stays unused', kcs: ['tr5a.slots-vs-pages'], levels: [0, 1, 2, 3] },
      { id: 'slots-take', title: 'The pages that slots take out of the pool', kcs: ['tr5a.slots-vs-pages'], levels: [0, 1, 2, 3] },
      { id: 'cap', title: 'The requests the adapter cap holds back', kcs: ['tr5a.slots-vs-pages'], levels: [1, 2] },
      { id: 'enough', title: 'The deployment that slots serve well', kcs: ['tr5a.slots-vs-pages'], levels: [0, 1, 2] },
      { id: 'pinned', title: 'What the pinned engines do with an adapter', kcs: ['tr5a.slots-vs-pages'], levels: [0, 1, 2] },
    ],
  },
  {
    id: 'tr6.exactness-test',
    version: 1,
    title: 'Testing a sampler for exactness',
    kcs: ['tr6.exactness-testing'],
    variants: [
      { id: 'df', title: 'The degrees of freedom of the test', kcs: ['tr6.exactness-testing'], levels: [0, 1, 2, 3] },
      { id: 'false-fail', title: 'How often an exact sampler fails by chance', kcs: ['tr6.exactness-testing'], levels: [0, 1, 2, 3] },
      { id: 'visible', title: 'Which check sees a bug', kcs: ['tr6.exactness-testing'], levels: [1, 2, 3] },
      { id: 'draws-needed', title: 'Draws until a bias shows', kcs: ['tr6.exactness-testing'], levels: [2, 3] },
    ],
  },
  {
    id: 'tr6.mask-fits',
    version: 1,
    title: 'The grammar mask against the forward',
    kcs: ['tr6.mask-overlap'],
    variants: [
      { id: 'gap', title: "The GPU's idle gap with a mask", kcs: ['tr6.mask-overlap'], levels: [0, 1, 2, 3] },
      { id: 'fits', title: 'How much of the fill the GPU waits for', kcs: ['tr6.mask-overlap'], levels: [1, 2, 3] },
      { id: 'heaviest', title: 'The heaviest grammar that adds nothing', kcs: ['tr6.mask-overlap'], levels: [2, 3] },
    ],
  },
  {
    id: 'tr6.mask-phases',
    version: 1,
    title: 'The four phases of a grammar mask',
    kcs: ['tr6.mask-phases'],
    variants: [
      { id: 'name', title: 'Name the phase', kcs: ['tr6.mask-phases'], levels: [0, 1, 2, 3] },
      { id: 'runs-on', title: 'What runs the phase', kcs: ['tr6.mask-phases'], levels: [0, 1, 2, 3] },
    ],
  },
  {
    id: 'tr6.verify-shape',
    version: 1,
    title: 'One speculative step',
    kcs: ['tr6.verify-shape'],
    variants: [
      { id: 'positions', title: 'The positions one verify step computes', kcs: ['tr6.verify-shape'], levels: [0, 1, 2, 3] },
      { id: 'tokens-out', title: 'The tokens one verify step emits', kcs: ['tr6.verify-shape'], levels: [0, 1, 2, 3] },
      { id: 'uniform', title: 'The graph that serves a speculative step', kcs: ['tr6.verify-shape'], levels: [1, 2, 3] },
    ],
  },
  {
    id: 'tr6.which-runner',
    version: 1,
    title: 'Proposers, and the runner they run on',
    kcs: ['tr6.proposer-families'],
    variants: [
      { id: 'needs', title: 'What a method drafts from', kcs: ['tr6.proposer-families'], levels: [0, 1, 2, 3] },
      { id: 'choose', title: 'The method for what the team has', kcs: ['tr6.proposer-families'], levels: [1, 2, 3] },
      { id: 'runner', title: 'The runner a configuration runs on', kcs: ['tr6.proposer-families'], levels: [0, 1, 2, 3] },
    ],
  },
  {
    id: 'tr8.goodput-denominator',
    version: 1,
    title: 'The denominator of a goodput',
    kcs: ['tr8.goodput-denominator'],
    variants: [
      { id: 'tool-prints', title: 'What a tool prints for a run', kcs: ['tr8.goodput-denominator'], levels: [0, 1, 2, 3] },
      { id: 'convert', title: 'A goodput over the other clock', kcs: ['tr8.goodput-denominator'], levels: [0, 1, 2, 3] },
      { id: 'which-clock', title: 'The clock a printed goodput divides by', kcs: ['tr8.goodput-denominator'], levels: [0, 1, 2, 3] },
    ],
  },
  {
    id: 'tr8.littles-law',
    version: 1,
    title: "Little's law as a check on a log",
    kcs: ['tr8.littles-law'],
    variants: [
      { id: 'in-flight', title: 'Requests in flight, from the rate and the latency', kcs: ['tr8.littles-law'], levels: [0, 1, 2, 3] },
      { id: 'solve-for', title: 'The latency or the rate, from the other two', kcs: ['tr8.littles-law'], levels: [0, 1, 2, 3] },
      { id: 'check', title: 'Whether a log agrees with itself', kcs: ['tr8.littles-law'], levels: [0, 1, 2, 3] },
    ],
  },
  {
    id: 'tr8.which-flag',
    version: 1,
    title: 'Which flag of the benchmark tools',
    kcs: ['tr8.tool-defaults', 'tr8.client-queue'],
    variants: [
      { id: 'at-fault-vllm', title: 'The flag of vllm bench serve at fault', kcs: ['tr8.tool-defaults'], levels: [0, 1, 2, 3] },
      { id: 'at-fault-sglang', title: 'The flag of sglang.bench_serving at fault', kcs: ['tr8.tool-defaults'], levels: [0, 1, 2, 3] },
      { id: 'default-does', title: 'What a tool does when a flag is left out', kcs: ['tr8.tool-defaults'], levels: [3] },
      { id: 'send-rate', title: 'The rate a capped run sends', kcs: ['tr8.client-queue', 'tr8.tool-defaults'], levels: [0, 1, 2, 3] },
    ],
  },
]

const BY_ID: ReadonlyMap<string, GenFace> = new Map(CATALOG.map((face) => [face.id, face]))

/** The face of the family called `id`, or undefined for an id this build has no family for (a lesson may name one that a later task builds). */
export function faceById(id: string, faces: readonly GenFace[] = CATALOG): GenFace | undefined {
  return faces === CATALOG ? BY_ID.get(id) : faces.find((face) => face.id === id)
}
