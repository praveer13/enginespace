import { useMemo, useState } from 'react'
import { Button } from '@/design/components/Button'
import type { ListAction } from '@/trace/list'
import { ListMode, TraceModes } from '@/trace/ListMode'
import type { TraceMode } from '@/trace/ListMode'
import type { Annotations } from '@/trace/marks'
import { TraceView } from '@/trace/TraceView'
import { asOneLaunch } from './graph-view'
import { caseOf } from '@es/play/gap-hunt/engine'
import { huntLevel } from '@es/play/gap-hunt/session'
import type { Drawing, HuntRun } from './types'

/*
 * Trace attribution's diagram (GAMES.md §6, "2D design"; TR3's design, items 9 and 10): the step of the case in play, drawn by the trace's own
 * instrument. At a desk it is the lanes (src/trace/TraceView.tsx): Canvas2D with at most 5,000 rectangles a frame, the keys of the viewer and
 * a DOM table of every span in view. Below the narrow breakpoint the step is the list of its stretches (src/trace/ListMode.tsx); either is
 * a switch away, so a keyboard at a desk can take the list too. On `graphs` the lanes are for reading, and a switch draws the replay as one launch or at node level.
 *
 * This file is a chunk of its own, loaded on the main thread when the level first draws: the viewer, its index of the trace and the list
 * come with it, and the game's route carries none of them (no worker: a synthetic trace is made by the session, and a pinned trace is at
 * most 10 steps). Neither drawing holds the marks: they come from the session through the bridge (bridge.ts), and what the learner asks
 * leaves as the session's actions.
 */

export interface View2DProps {
  run: HuntRun
  /** The marks the drawings show, from the session (bridge.ts `notesOf`). */
  notes: Annotations
  /** How the step is drawn now, and the way to switch. */
  drawing: Drawing
  onDrawing: (drawing: Drawing) => void
  /** A change the learner made on the lanes. */
  onLanes: (next: Annotations) => void
  /** What a pick in the list asks for. */
  onList: (actions: readonly ListAction[]) => void
}

/** How much of the step's length is shown either side of it when the lanes open on it. */
const MARGIN = 0.04

export default function View2D({ run, notes, drawing, onDrawing, onLanes, onList }: View2DProps) {
  // The case in play, read here and not from types.ts: this chunk imports nothing that only the game's own chunk holds, or the build would
  // fold the game's page into a chunk this one shares (verify:bundle looks for the game's own chunk).
  const { view } = run
  const found = caseOf(huntLevel(run.level, run.seed), view.at)
  const c = { trace: found.hunt.trace, step: found.hunt.step, fromNs: found.fromNs, toNs: found.toNs }
  const graphs = view.level === 'graphs'
  const [replay, setReplay] = useState<'launch' | 'node'>('launch')
  const trace = useMemo(() => (graphs && replay === 'launch' ? asOneLaunch(c.trace) : c.trace), [graphs, replay, c.trace])
  const span = c.toNs - c.fromNs
  const opening = useMemo(() => ({ fromNs: Math.max(0, c.fromNs - Math.round(span * MARGIN)), toNs: c.toNs + Math.round(span * MARGIN) }), [c.fromNs, c.toNs, span])
  // A trace's id is its place in the run, never its seed: nothing on the page says what the seed was (DC-D).
  const traceId = `step-${view.at + 1}${graphs ? `-${replay}` : ''}`
  const listable = view.level === 'gap' || view.level === 'attribute'
  return (
    <div className="es-hunt-diagram" data-hunt-diagram="" data-drawing={drawing}>
      {graphs ? (
        <div role="group" aria-label="Draw the replay" className="es-hunt-replay" data-hunt-replay="">
          <span className="es-hunt-replay__label" aria-hidden="true">
            Draw the replay
          </span>
          <Button size="sm" aria-pressed={replay === 'launch'} variant={replay === 'launch' ? 'ink' : 'plate'} onClick={() => setReplay('launch')} data-replay="launch">
            As one launch
          </Button>
          <Button size="sm" aria-pressed={replay === 'node'} variant={replay === 'node' ? 'ink' : 'plate'} onClick={() => setReplay('node')} data-replay="node">
            At node level
          </Button>
        </div>
      ) : null}
      {listable ? <TraceModes mode={drawing as TraceMode} onMode={onDrawing} /> : null}
      {drawing === 'list' && listable ? (
        <ListMode trace={trace} traceId={traceId} headingLevel={3} notes={notes} onActions={(actions) => onList(actions)} initialStep={c.step} />
      ) : (
        <TraceView
          trace={trace}
          traceId={traceId}
          headingLevel={3}
          initialWindow={opening}
          notes={graphs ? undefined : notes}
          onNotesChange={graphs ? undefined : onLanes}
          readOnly={graphs}
          marks={false}
        />
      )}
    </div>
  )
}

