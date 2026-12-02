import { DISPATCH_TABLES } from '@es/sim/steploop'
import { Sheet } from '@/design/components/Sheet'
import { ProductionLines } from './full/Production'
import { PRODUCTION } from './full/production-lines'

/*
 * The `keys` level's card (GAMES.md §3.2; D-041; Q-10): the level waits for the owner's dispatcher tables. It teaches which adapter counts
 * to capture under a memory budget, and so grades a learner against the model's port of vLLM's two dispatchers; a port that nothing has
 * held to the pinned code's own answers must not grade anyone. The card says so in the kitchen's words and the engine's, and shows the
 * facts the level's In-production card will cite, which are claims and wait for nothing.
 */
export function KeysWaiting() {
  return (
    <div className="flex max-w-3xl flex-col gap-6" data-keys-waiting={DISPATCH_TABLES.status}>
      <Sheet as="section" width="full" hole={false} head="Keys" meta="not yet open" titleAs="h2" title="Reference dispatch tables not recorded yet" lamp>
        <p className="es-type-body">
          This level drills graph replay per count of LoRA adapters: which adapter counts to capture as CUDA graphs when their space comes out of the KV page pool before its pages are
          counted. Every step looks its graph up by a key, and the key is the runner&apos;s: MRV2&apos;s descriptor, or the legacy runner&apos;s, with has_lora.
        </p>
        <p className="es-type-body">
          The level grades against the course&apos;s port of vLLM&apos;s two dispatchers, and those reference tables have not been recorded from vLLM yet. Until they are recorded and
          checked, this level stays closed. You can play every other level of Step loop and read the production facts below meanwhile.
        </p>
      </Sheet>
      <Sheet as="section" width="full" hole={false} titleAs="h3" title="In production: the dispatch keys">
        <ProductionLines lines={PRODUCTION.keys} />
      </Sheet>
    </div>
  )
}
