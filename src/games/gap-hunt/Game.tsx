import { GAP_HUNT } from '@es/play/gap-hunt/entry'
import { huntSession } from '@es/play/gap-hunt/session'
import { ROSTER } from '@es/play/roster'
import { Frame } from '@/games/kit/Frame'
import type { GameProps } from '@/games/registry'

/* Trace attribution (`gap-hunt`): a skeleton in the frame, registered, to measure the route (W2-T20's first commit). */

const ROLE = ROSTER.find((entry) => entry.id === GAP_HUNT.id)?.role ?? ''

export default function Game({ level, onFinish }: GameProps) {
  const entry = GAP_HUNT.levels.find((candidate) => candidate.id === level) ?? GAP_HUNT.levels[0]
  return (
    <Frame
      game={GAP_HUNT}
      role={ROLE}
      session={huntSession}
      level={entry.id}
      levelTitle={entry.title}
      seed={entry.practiceSeed}
      seedInPage={false}
      mode="practice"
      onFinish={onFinish}
      ledger={onFinish !== undefined}
      goal={() => ({ aim: '', control: '', target: '', ends: '' })}
      diagram={() => null}
      legend={() => null}
      dock={() => null}
      readout={() => null}
      result={() => null}
      mirror={() => null}
      parts={[]}
      howTo={null}
      titleBlock={{ model: 'Model of a step, synthetic', clock: 'Clock: ns, synthetic', leavesOut: null }}
    />
  )
}
