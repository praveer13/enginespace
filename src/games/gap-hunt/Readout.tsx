import type { ReactNode } from 'react'
import type { HuntView } from '@es/play/gap-hunt/view'
import { DeltaChip } from '@/design/components/DeltaChip'
import { Stamp } from '@/design/components/Stamp'
import { useDeltas } from '@/games/kit/moments'
import { Ns } from './Text'

/*
 * Trace attribution's readout strip (REDESIGN §2.6): three or four numbers in the numeric face, with one stamp for the strip. The step's
 * length, the learner's own marks, the ns no mark covers (on `attribute`, where it has to reach 0), and on a graded run the steps submitted.
 * None of them is the answer to the guess: they count what the learner did, and the step's length, which the trace prints anyway.
 */

interface Item {
  readonly id: string
  readonly label: string
  readonly count: number
  readonly value: ReactNode
}

function itemsOf(view: HuntView): readonly Item[] {
  const own = view.marks.filter((mark) => !mark.locked).length
  const submitted = view.passed.filter((passed) => passed !== null).length
  const items: Item[] = [
    { id: 'window', label: 'ns in the step', count: view.window.ns, value: <Ns value={view.window.ns} /> },
  ]
  // `graphs` asks a count, and takes no marks.
  if (view.level !== 'graphs') items.push({ id: 'marks', label: 'your marks', count: own, value: <span className="font-numeric">{own}</span> })
  if (view.level === 'attribute') items.push({ id: 'unaccounted', label: 'ns unaccounted', count: view.unaccountedNs, value: <Ns value={view.unaccountedNs} /> })
  if (view.of > 1)
    items.push({
      id: 'submitted',
      label: 'steps submitted',
      count: submitted,
      value: (
        <>
          <span className="font-numeric">{submitted}</span> of <span className="font-numeric">{view.of}</span>
        </>
      ),
    })
  return items
}

export function Readout({ view }: { view: HuntView }) {
  const items = itemsOf(view)
  const deltas = useDeltas(Object.fromEntries(items.map((item) => [item.id, item.count])))
  return (
    <div className="es-hunt-strip" data-hunt-readout="">
      <div className="es-hunt-strip__head">
        <span>Readout</span>
        <Stamp word="synthetic" className="es-hunt-strip__stamp" />
      </div>
      <dl className="es-hunt-strip__list">
        {items.map((item) => (
          <div key={item.id} className="es-hunt-strip__item" data-readout-id={item.id} data-callout-above="">
            <dt className="es-hunt-strip__label">{item.label}</dt>
            <dd className="es-hunt-strip__value font-numeric">
              {item.value}
              {deltas[item.id] === undefined || item.id === 'window' ? null : <DeltaChip key={deltas[item.id].key} value={deltas[item.id].value} className="es-hunt-strip__delta" />}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
