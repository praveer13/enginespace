import { useEffect, useId, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import type { Category } from '@es/sim/trace'
import { copyOf } from '@es/play/gap-hunt/copy'
import { huntLevel } from '@es/play/gap-hunt/session'
import { HUNT_CATEGORY_ORDER } from '@es/play/gap-hunt/types'
import type { HuntAction } from '@es/play/gap-hunt/types'
import { GAP_WORD } from '@/copy/terms'
import { Button } from '@/design/components/Button'
import { Marker } from '@/design/components/Marker'
import { sameAction } from '@/games/kit/first-move'
import { SlotGlyph } from '@/trace/SlotGlyph'
import { slotOfCategory } from '@/trace/words'
import { bringIntoBox } from './box'
import { caseInPlay, spanNameOf, spansIn } from './types'
import type { Drawing, HuntRun, SpanRow } from './types'
import { Ns, Words } from './Text'
import { categoryTerm } from './words'

/*
 * Trace attribution's dock (GAMES.md §6, "Core loop"): the guess first, then the level's own controls, then Submit.
 *
 *   `gap` and `attribute`  the guess (which category takes the most of the step), then the marks: the counter that must reach 0, the cause,
 *                          Submit, and the learner's own marks, each with a way to take it back. The marks are made on the drawing: the
 *                          lanes at a desk, the list on a phone.
 *   `read`                 two lists: the launch calls of the step and its kernels, each a radio. A pick is the session's action, as M and X
 *                          on the lanes are.
 *   `graphs`               the count, and Commit, which ends the level.
 *
 * Nothing over the hand moves: Submit and the lines over it keep their place while marks come and go, and the list of marks grows under
 * them. After the guess is committed, focus goes to the marks' heading, a value and not a control, so a second Enter presses nothing.
 */

export interface ControlsProps {
  run: HuntRun
  drawing: Drawing
  /** Why the last request was refused, in words, or null. */
  notice: string | null
  /** Takes the learner's own mark at `index` back. */
  onUnmark: (index: number) => void
}

const focusOn = (element: HTMLElement | null | undefined) => {
  element?.focus({ preventScroll: true })
  bringIntoBox(element ?? null)
}

export function Controls({ run, drawing, notice, onUnmark }: ControlsProps) {
  const { view } = run
  const root = useRef<HTMLDivElement>(null)
  // The guess committed: focus goes on to the head of what comes next, where a second press of Enter does nothing.
  // So does a submitted step: the next step's guess takes its place, and focus goes to its heading, not to the page.
  const phase = useRef(`${view.at}|${view.phase}`)
  useEffect(() => {
    const now = `${view.at}|${view.phase}`
    if (phase.current === now) return
    phase.current = now
    const active = document.activeElement
    const lost = active === null || active === document.body || !active.isConnected
    if (lost || root.current?.contains(active) === true) focusOn(root.current?.querySelector<HTMLElement>('[data-hunt-head]'))
  })
  if (view.phase === 'over') return null
  const graded = view.of > 1
  return (
    <div ref={root} className="es-hunt-dock" data-hunt-controls="" data-phase={view.phase}>
      {graded ? (
        <p className="es-hunt-dock__case" data-hunt-case="">
          The step to attribute: <span className="font-numeric">{view.at + 1}</span> of <span className="font-numeric">{view.of}</span>
        </p>
      ) : null}
      {view.phase === 'commit' ? (
        run.intro.askShown ? (
          view.level === 'graphs' ? (
            <CountGuess run={run} />
          ) : (
            <CategoryGuess run={run} />
          )
        ) : null
      ) : view.level === 'read' ? (
        <ReadPicks run={run} notice={notice} />
      ) : (
        <MarksPanel run={run} drawing={drawing} notice={notice} onUnmark={onUnmark} />
      )}
    </div>
  )
}

/* ------------------------------------------------------------------------------------------------------------------ */
/* The guesses                                                                                                        */
/* ------------------------------------------------------------------------------------------------------------------ */

function CategoryGuess({ run }: { run: HuntRun }) {
  const name = useId()
  const head = useId()
  const [picked, setPicked] = useState<number | null>(null)
  const ask = copyOf(huntLevel(run.level, run.seed), GAP_WORD).predict?.ask ?? ''
  const commit = () => {
    if (picked !== null) run.dispatch({ t: 'commit', prediction: picked })
  }
  return (
    <fieldset className="es-hunt-guess" data-hunt-predict="" aria-labelledby={head}>
      <h3 id={head} className="es-hunt-dock__title" tabIndex={-1} data-hunt-head="">
        Your guess
      </h3>
      <p className="es-hunt-dock__lead">{ask}</p>
      <div className="es-hunt-plates" role="radiogroup" aria-label="Your guess">
        {HUNT_CATEGORY_ORDER.map((category, at) => (
          <label key={category} className="es-hunt-plate" data-cat={category}>
            <input type="radio" name={name} value={category} checked={picked === at} onChange={() => setPicked(at)} />
            <SlotGlyph slot={slotOfCategory(category)} size="0.95em" />
            <span>{categoryTerm(category)}</span>
          </label>
        ))}
      </div>
      <div className="es-hunt-dock__act">
        <Button variant="ink" onClick={commit} disabled={picked === null} data-hunt-commit="">
          Commit
        </Button>
        <p className="es-hunt-dock__why">{picked === null ? 'Pick one, then commit: the run answers it.' : 'The guess comes before any mark, and stays.'}</p>
      </div>
    </fieldset>
  )
}

function CountGuess({ run }: { run: HuntRun }) {
  const id = useId()
  const head = useId()
  const [text, setText] = useState('')
  const value = /^\d{1,3}$/.test(text.trim()) ? Number(text.trim()) : null
  const ask = copyOf(huntLevel(run.level, run.seed), GAP_WORD).predict?.ask ?? ''
  const commit = () => {
    if (value !== null) run.dispatch({ t: 'commit', prediction: value })
  }
  const onKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if ((event.key === 'Enter' || event.key === 'NumpadEnter') && !event.repeat) {
      event.preventDefault()
      commit()
    }
  }
  return (
    <fieldset className="es-hunt-guess" data-hunt-count="" aria-labelledby={head}>
      <h3 id={head} className="es-hunt-dock__title" tabIndex={-1} data-hunt-head="">
        Your count
      </h3>
      <p className="es-hunt-dock__lead">{ask}</p>
      <div className="es-hunt-dock__act">
        <label htmlFor={id} className="sr-only">
          Your count, in kernels
        </label>
        <input id={id} className="es-hunt-count" type="text" inputMode="numeric" autoComplete="off" value={text} onChange={(event) => setText(event.target.value)} onKeyDown={onKey} />
        <span className="es-hunt-dock__unit">kernels</span>
        <Button variant="ink" onClick={commit} disabled={value === null} data-hunt-commit="">
          Commit
        </Button>
      </div>
      <p className="es-hunt-dock__why">The level ends on the count you commit.</p>
    </fieldset>
  )
}

/* ------------------------------------------------------------------------------------------------------------------ */
/* `read`: a launch call and its kernel                                                                               */
/* ------------------------------------------------------------------------------------------------------------------ */

function ReadPicks({ run, notice }: { run: HuntRun; notice: string | null }) {
  const { view } = run
  const c = caseInPlay(run)
  const calls = spansIn(c, 'launch')
  const kernels = spansIn(c, 'kernel')
  const callGroup = useId()
  const kernelGroup = useId()
  const own = view.marks.findIndex((mark) => !mark.locked)
  const mine = own < 0 ? null : view.marks[own]
  const markedKernel = mine === null ? null : (kernels.find((k) => k.startNs === mine.fromNs && k.startNs + k.durNs === mine.toNs)?.span ?? null)
  const pickKernel = (row: SpanRow) => {
    const actions: HuntAction[] = own < 0 ? [] : [{ t: 'unmark', index: own }]
    actions.push({ t: 'mark', from: row.startNs, to: row.startNs + row.durNs, category: 'kernel' })
    for (const action of actions) run.dispatch(action)
  }
  const ring = run.intro.ring
  // The first run points at the launch call: the ringed call is brought whole into the dock's view when the ring comes (the learner pressed Next).
  const picks = useRef<HTMLDivElement>(null)
  const ringed = ring !== null
  useEffect(() => {
    if (!ringed) return
    // After the first run's own step has taken focus to its title, so the ring is the last thing brought into view.
    const timer = window.setTimeout(() => bringIntoBox(picks.current?.querySelector('.es-marker[data-kind="ring"]') ?? null), 60)
    return () => window.clearTimeout(timer)
  }, [ringed])
  return (
    <div className="es-hunt-read" ref={picks}>
      <h3 className="es-hunt-dock__title" tabIndex={-1} data-hunt-head="">
        A launch call and its kernel
      </h3>
      <fieldset className="es-hunt-picks" data-hunt-calls="">
        <legend className="es-hunt-dock__sub">The launch call</legend>
        <div className="es-hunt-picks__list">
          {calls.map((row) => {
            const action: HuntAction = { t: 'cause', event: row.span }
            const choice = (
              <label key={row.span} className="es-hunt-pick" data-span={row.span}>
                <input type="radio" name={callGroup} checked={view.cause === row.span} onChange={() => run.dispatch(action)} />
                <SpanLine row={row} fromNs={c.fromNs} />
              </label>
            )
            return sameAction(ring, action) ? (
              <Marker key={row.span} kind="ring" word="now" className="es-hunt-ring">
                {choice}
              </Marker>
            ) : (
              choice
            )
          })}
        </div>
      </fieldset>
      <fieldset className="es-hunt-picks" data-hunt-kernels="">
        <legend className="es-hunt-dock__sub">The kernel it started</legend>
        <div className="es-hunt-picks__list">
          {kernels.map((row) => (
            <label key={row.span} className="es-hunt-pick" data-span={row.span}>
              <input type="radio" name={kernelGroup} checked={markedKernel === row.span} onChange={() => pickKernel(row)} />
              <SpanLine row={row} fromNs={c.fromNs} />
            </label>
          ))}
        </div>
      </fieldset>
      <Submit run={run} notice={notice} missing={view.cause === null ? 'Pick the launch call first.' : mine === null ? 'Pick the kernel it started.' : null} />
    </div>
  )
}

function SpanLine({ row, fromNs }: { row: SpanRow; fromNs: number }) {
  return (
    <span className="es-hunt-pick__words">
      <code className="es-hunt-pick__name">{row.name}</code>
      <span className="es-hunt-pick__facts">
        {row.startNs < fromNs ? (
          <>
            <Ns value={fromNs - row.startNs} /> ns before the step
          </>
        ) : (
          <>
            <Ns value={row.startNs - fromNs} /> ns into the step
          </>
        )}
        , <Ns value={row.durNs} /> ns long, correlation id {row.corr < 0 ? 'none' : <span className="font-numeric">{row.corr}</span>}
      </span>
    </span>
  )
}

/* ------------------------------------------------------------------------------------------------------------------ */
/* `gap` and `attribute`: the marks                                                                                   */
/* ------------------------------------------------------------------------------------------------------------------ */

function MarksPanel({ run, drawing, notice, onUnmark }: { run: HuntRun; drawing: Drawing; notice: string | null; onUnmark: (index: number) => void }) {
  const { view } = run
  const c = caseInPlay(run)
  const attribute = view.level === 'attribute'
  const own = view.marks.map((mark, index) => ({ mark, index })).filter(({ mark }) => !mark.locked)
  const locked = view.marks.length - own.length
  // The list keeps the room of the most marks it has held in this step: a mark taken back leaves its row blank, so the dock's scroll does not
  // close up and carry Submit and the lines over it down under the hand.
  const [most, setMost] = useState({ at: view.at, rows: own.length })
  const rows = most.at === view.at ? Math.max(most.rows, own.length) : own.length
  if (most.at !== view.at || most.rows !== rows) setMost({ at: view.at, rows })
  const blanks = rows - own.length
  const missing = view.cause === null ? 'Name the cause before you submit.' : attribute && view.unaccountedNs > 0 ? 'Every ns of the step needs a category before you submit.' : !attribute && own.length === 0 ? 'Mark the gap before you submit.' : null
  return (
    <div className="es-hunt-marks">
      <h3 className="es-hunt-dock__title" tabIndex={-1} data-hunt-head="">
        Your marks
      </h3>
      <dl className="es-hunt-status">
        {attribute ? (
          <div data-hunt-unaccounted="">
            <dt>Unaccounted</dt>
            <dd>
              <Ns value={view.unaccountedNs} /> ns <span className="es-hunt-status__of">of <Ns value={view.window.ns} /></span>
            </dd>
          </div>
        ) : (
          <div data-hunt-unaccounted="">
            <dt>Marks of yours</dt>
            <dd>
              <span className="font-numeric">{own.length}</span>
              {locked > 0 ? <span className="es-hunt-status__of"> and {locked} of the GPU&apos;s own work, which came marked</span> : null}
            </dd>
          </div>
        )}
        <div data-hunt-cause="">
          <dt>The cause</dt>
          <dd>{view.cause === null ? <span className="es-hunt-status__none">none named yet</span> : <code>{spanNameOf(c, view.cause)}</code>}</dd>
        </div>
      </dl>
      <Submit run={run} notice={notice} missing={missing} />
      <p className="es-hunt-dock__how">
        {drawing === 'list' ? (
          <>Pick a category for each stretch in the list, and the cause under it.</>
        ) : (
          <>
            In the lanes, <kbd>K</kbd> and <kbd>J</kbd> walk a lane&apos;s edges, <kbd>M</kbd> starts a mark and ends it, <kbd>1</kbd> to <kbd>4</kbd> give it a
            category and <kbd>X</kbd> names the call at the cursor as the cause. The buttons over the lanes do the same.
          </>
        )}
      </p>
      {own.length + blanks === 0 ? null : (
        <ol className="es-hunt-own" aria-label="Your marks, in the order you made them">
          {own.map(({ mark, index }) => (
            <li key={`${index}-${mark.fromNs}-${mark.toNs}-${mark.category}`} className="es-hunt-own__item" data-own-mark={index}>
              <SlotGlyph slot={slotOfCategory(mark.category as Category)} size="0.95em" />
              <span className="es-hunt-own__words">
                <strong>{categoryTerm(mark.category)}</strong>, <Ns value={mark.fromNs - c.fromNs} /> to <Ns value={mark.toNs - c.fromNs} /> ns into the step
              </span>
              <Button size="sm" variant="quiet" onClick={() => onUnmark(index)} aria-label={`Take back the ${categoryTerm(mark.category)} mark from ${mark.fromNs - c.fromNs} ns`}>
                Take back
              </Button>
            </li>
          ))}
          {Array.from({ length: blanks }, (_, at) => (
            <li key={`blank-${at}`} className="es-hunt-own__item" data-own-blank="" aria-hidden="true" />
          ))}
        </ol>
      )}
    </div>
  )
}

/** Submit, with what is still missing under it and why the last request was refused: lines that keep their room, so Submit never moves. */
function Submit({ run, notice, missing }: { run: HuntRun; notice: string | null; missing: string | null }) {
  const { view } = run
  const last = view.at === view.of - 1
  return (
    <div className="es-hunt-dock__act es-hunt-submit">
      <Button variant="ink" onClick={() => run.dispatch({ t: 'submit' })} disabled={!view.canSubmit} data-hunt-submit="">
        {view.of > 1 && !last ? 'Submit this step' : 'Submit'}
      </Button>
      <p className="es-hunt-dock__why" data-hunt-missing="">
        {missing ?? (view.of > 1 && !last ? 'The next step opens when you submit this one.' : 'Ready to submit.')}
      </p>
      <p className="es-hunt-dock__notice" role="status" data-hunt-notice="">
        {notice === null ? null : <Words line={notice} />}
      </p>
    </div>
  )
}
