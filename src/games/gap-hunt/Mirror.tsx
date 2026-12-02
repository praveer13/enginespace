import { MirrorTable, type MirrorColumn, type MirrorRow } from '@/games/kit/MirrorTable'
import { SlotGlyph } from '@/trace/SlotGlyph'
import { slotOfCategory } from '@/trace/words'
import { caseInPlay, spanNameOf } from './types'
import type { HuntRun } from './types'
import { Ns } from './Text'
import { categoryTerm } from './words'

/*
 * Trace attribution's state as a table (GAMES.md §2.6, "Legible"; A§6.9): every mark the session holds, in its order, with its category, its
 * edges in ns into the step and its length, and whether it came with the step; above it, the step's length, the ns no mark covers and the
 * cause. The drawing's own table (the span table under the lanes) lists the trace; this one lists the run.
 */

const COLUMNS: readonly MirrorColumn[] = [
  { key: 'mark', head: 'Mark' },
  { key: 'category', head: 'Category' },
  { key: 'from', head: 'From, ns into the step', numeric: true },
  { key: 'to', head: 'To, ns into the step', numeric: true },
  { key: 'length', head: 'Length, ns', numeric: true },
  { key: 'whose', head: 'Made by' },
]

export function Mirror({ run }: { run: HuntRun }) {
  const { view } = run
  const c = caseInPlay(run)
  const rows: MirrorRow[] = view.marks.map((mark, at) => ({
    id: `mark-${at}`,
    cells: {
      mark: <span className="font-numeric">{at + 1}</span>,
      category: (
        <span className="inline-flex items-center gap-1">
          <SlotGlyph slot={slotOfCategory(mark.category)} size="0.95em" />
          {categoryTerm(mark.category)}
        </span>
      ),
      from: <Ns value={mark.fromNs - c.fromNs} />,
      to: <Ns value={mark.toNs - c.fromNs} />,
      length: <Ns value={mark.toNs - mark.fromNs} />,
      whose: mark.locked ? 'came with the step' : 'you',
    },
  }))
  return (
    <MirrorTable
      head="Marks"
      caption="The marks of the step, in the order they were made"
      columns={COLUMNS}
      rows={rows}
      empty="No marks yet."
      summary={
        <>
          The step is <Ns value={view.window.ns} /> ns long, synthetic. {view.level === 'attribute' ? <>Unaccounted: <Ns value={view.unaccountedNs} /> ns. </> : null}
          {view.cause === null ? 'No cause is named.' : <>The cause named: <code>{spanNameOf(c, view.cause)}</code>.</>}
        </>
      }
    />
  )
}
