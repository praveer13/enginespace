import { lazy, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { drawInBand, levelOf } from '@es/play'
import { copyOf } from '@es/play/gap-hunt/copy'
import { GAP_HUNT } from '@es/play/gap-hunt/entry'
import { huntLevel, huntSession } from '@es/play/gap-hunt/session'
import type { HuntAction, HuntLevelId } from '@es/play/gap-hunt/types'
import { ROSTER } from '@es/play/roster'
import { GAP_WORD } from '@/copy/terms'
import { Button } from '@/design/components/Button'
import { Legend } from '@/design/components/Legend'
import { LevelMenu } from '@/design/components/LevelMenu'
import { Frame } from '@/games/kit/Frame'
import type { GameProps } from '@/games/registry'
import { ProveContext } from '@/prove/context'
import type { ListAction } from '@/trace/list'
import type { Annotations } from '@/trace/marks'
import { useNarrow } from '@/trace/useNarrow'
import { slotOfCategory } from '@/trace/words'
import { fromLanes, fromList, notesOf } from './bridge'
import type { Bridged, Waiting } from './bridge'
import { WorldCard } from './Card'
import { Controls } from './Controls'
import { keepFocusInBox } from './box'
import { guardPresses } from './hand'
import { huntKit, partRows } from './kit'
import { Mirror } from './Mirror'
import { Readout } from './Readout'
import { causeRuleOf, caseInPlay } from './types'
import type { Drawing, HuntMode, HuntRun } from './types'
import { Words } from './Text'
import { categoryMeaning, categoryTerm } from './words'
import './gap-hunt.css'

/*
 * Trace attribution (`gap-hunt`, GAMES.md §6): the learner attributes a step of a trace. The page is the instrument frame
 * (src/games/kit/Frame.tsx) around the step's drawing, its dock, its readout and its table. The frame owns the run and its action log; the
 * session owns the marks; this file wires the two drawings to the session through the bridge (bridge.ts), and gives the frame its parts.
 *
 * Levels (TR3's design, items 5 and 6): `read` and `graphs` are practice; `gap` and `attribute` are practice on their pinned seed and graded on
 * any other, three new steps, no undo. `attribute` is the module's Prove level: `?mode=prove` opens it in Prove mode (src/prove), and the
 * frame's foot offers the way in. Two levels wait for traces the course does not have yet: the level menu lists them, unavailable, and How to
 * play says why. The seed of a graded run is never on the page (`seedInPage: false`): a test build reads it through the hook.
 */

const ROLE = ROSTER.find((entry) => entry.id === GAP_HUNT.id)?.role ?? ''

/** The drawing: a chunk of its own, with the trace viewer and the list (View2D.tsx). */
const View2D = lazy(() => import('./View2D'))
/** The result loads when a run ends, not before. */
const Debrief = lazy(() => import('./Debrief').then((module) => ({ default: module.Debrief })))

/** The two levels that wait (TR3's design, item 5), as the level menu lists them and How to play says why. */
export const WAITING_LEVELS = [
  {
    id: 'pinned',
    title: 'Real traces',
    line: "Traces captured from vLLM on real GPUs are not recorded yet. Every trace here is made by the course's model of the step loop, and a graded run of Every nanosecond on those traces counts for this module meanwhile.",
  },
  {
    id: 'yours',
    title: 'Your trace',
    line: "Opening a trace of your own arrives with the profiling lab, which is not published yet. Until then, every level runs on traces the course's model makes.",
  },
] as const

/** A fresh seed that this level's band accepts, from the browser's entropy: unseen, not secret (ASSESSMENT §4.1). */
function freshSeed(level: string): number {
  return drawInBand(huntSession, level, crypto.getRandomValues(new Uint32Array(1))[0])
}

/** The seed a graded run of a level starts on, drawn now; none for practice, or for a level that is not graded. */
function drawFor(level: string, mode: HuntMode): { level: string; seed: number } | null {
  return mode === 'graded' && levelOf(GAP_HUNT, level)?.graded ? { level, seed: freshSeed(level) } : null
}

export default function Game({ level, mode: asked = 'practice', placement = 'page', rev, onFinish }: GameProps) {
  const known = (id: string | undefined) => GAP_HUNT.levels.find((entry) => entry.id === id)?.id ?? GAP_HUNT.levels[0].id
  const [prop, setProp] = useState({ level, mode: asked })
  const [levelId, setLevelId] = useState(() => known(level))
  const [mode, setMode] = useState<HuntMode>(asked)
  const [drawn, setDrawn] = useState<{ level: string; seed: number } | null>(() => drawFor(known(level), asked))
  if (prop.level !== level || prop.mode !== asked) {
    setProp({ level, mode: asked })
    setLevelId(known(level))
    setMode(asked)
    setDrawn(drawFor(known(level), asked))
  }
  const embedded = placement === 'embed'
  // In a Prove run (src/prove) the way on is Leave Prove mode: a Next level would play a level that is not the Prove level.
  const proving = useContext(ProveContext) !== null
  const entry = levelOf(GAP_HUNT, levelId) ?? GAP_HUNT.levels[0]
  const at = GAP_HUNT.levels.findIndex((candidate) => candidate.id === entry.id)
  const after = embedded || proving ? null : (GAP_HUNT.levels[at + 1] ?? null)
  const graded = mode === 'graded' && entry.graded
  const seed = graded ? (drawn !== null && drawn.level === entry.id ? drawn.seed : entry.practiceSeed) : entry.practiceSeed

  function choose(next: string, nextMode: HuntMode) {
    const target = levelOf(GAP_HUNT, next) ?? GAP_HUNT.levels[0]
    setLevelId(target.id)
    setMode(nextMode)
    setDrawn(drawFor(target.id, nextMode))
  }

  // Moving on replaces the page's content, and the control that was pressed may go with it: focus goes back to the game.
  const host = useRef<HTMLDivElement>(null)
  const moved = useRef(false)
  useEffect(() => {
    if (!moved.current) return
    moved.current = false
    host.current?.querySelector<HTMLElement>('[data-game]')?.focus({ preventScroll: true })
  }, [levelId, mode])

  const menu = embedded ? undefined : (
    <LevelMenu
      label="Level"
      value={entry.id}
      levels={[
        ...GAP_HUNT.levels.map((candidate) => ({ id: candidate.id, title: candidate.title, mode: candidate.id === entry.id ? (graded ? 'graded' : 'practice') : candidate.graded ? 'graded' : 'practice' }) as const),
        ...WAITING_LEVELS.map((waiting) => ({ id: waiting.id, title: waiting.title, mode: waiting.id === 'pinned' ? 'graded' : 'practice', unavailable: true }) as const),
      ]}
      onChange={(id) => {
        if (levelOf(GAP_HUNT, id) === undefined) return
        moved.current = true
        choose(id, 'practice')
      }}
    />
  )

  const modeSwitch = (
    <>
      <span className="es-hunt__mode" data-hunt-mode={graded ? 'graded' : 'practice'}>
        {graded ? 'Graded: three new steps, no undo.' : entry.graded ? 'Practice, with undo. New numbers deals three new steps to practise on.' : 'Practice, with undo. New numbers deals a new step.'}
      </span>
      {entry.graded ? (
        <Button
          size="sm"
          variant="plate"
          onClick={() => {
            moved.current = true
            choose(entry.id, graded ? 'practice' : 'graded')
          }}
        >
          {graded ? 'Back to practice' : 'Start a graded run'}
        </Button>
      ) : null}
    </>
  )

  return (
    <div ref={host} className="flex flex-col gap-6">
      <HuntLevel
        key={`${entry.id}|${graded ? 'graded' : 'practice'}`}
        levelId={entry.id as HuntLevelId}
        levelTitle={entry.title}
        seed={seed}
        mode={graded ? 'graded' : 'practice'}
        embedded={embedded}
        rev={rev}
        onFinish={onFinish}
        ledger={onFinish !== undefined}
        menu={menu}
        modeSwitch={modeSwitch}
        next={after === null ? null : { id: after.id, title: after.title }}
        onNext={() => {
          if (after === null) return
          moved.current = true
          choose(after.id, 'practice')
        }}
      />
    </div>
  )
}

interface LevelProps {
  levelId: HuntLevelId
  levelTitle: string
  seed: number
  mode: HuntMode
  embedded: boolean
  rev: string | undefined
  onFinish: GameProps['onFinish']
  ledger: boolean
  menu: ReactNode
  modeSwitch: ReactNode
  next: { id: string; title: string } | null
  onNext: () => void
}

/** What waits on the lanes, and what the session refused, each kept with the step and the turn it belongs to. */
interface Held {
  readonly at: number
  readonly waiting: readonly Waiting[]
  /** Counts up when the drawings must be given the session's marks again: after a refusal. */
  readonly sync: number
  readonly notice: { readonly turns: number; readonly why: string } | null
}

const START: Held = { at: 0, waiting: [], sync: 0, notice: null }

const sameWaiting = (a: readonly Waiting[], b: readonly Waiting[]): boolean => a.length === b.length && a.every((w, i) => w.fromNs === b[i].fromNs && w.toNs === b[i].toNs)

/** One level's frame. How the step is drawn on a phone is the page's choice, and a new level starts it again. */
function HuntLevel({ levelId, levelTitle, seed, mode, embedded, rev, onFinish, ledger, menu, modeSwitch, next, onNext }: LevelProps) {
  const kit = useCallback((at: number) => huntKit(levelId, at), [levelId])
  const narrow = useNarrow()
  const listable = levelId === 'gap' || levelId === 'attribute'
  // The lanes at a desk and the list on a phone, and either a switch away: the list is the step's controls as a table, by keys or by touch.
  const [chosen, setChosen] = useState<Drawing | null>(null)
  const drawing: Drawing = listable ? (chosen ?? (narrow ? 'list' : 'lanes')) : 'lanes'
  const [held, setHeld] = useState<Held>(START)

  // A press that lands where the last one did, on a control that came up under it in between, is ignored (hand.ts).
  const wrap = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const root = wrap.current
    if (root === null) return undefined
    const undo = [guardPresses(root), keepFocusInBox(root)]
    return () => undo.forEach((step) => step())
  }, [])

  /** Applies what the bridge says: the actions, in order, or the reason the session would refuse, said aloud and in the dock. */
  const apply = (run: HuntRun, bridged: Bridged) => {
    const at = run.view.at
    if (!bridged.ok) {
      run.announce(bridged.why)
      setHeld((now) => ({ at, waiting: now.at === at ? now.waiting : [], sync: now.sync + 1, notice: { turns: run.turns, why: bridged.why } }))
      return
    }
    setHeld((now) => (now.at === at && now.notice === null && sameWaiting(now.waiting, bridged.waiting) ? now : { at, waiting: bridged.waiting, sync: now.sync, notice: null }))
    for (const action of bridged.actions) run.dispatch(action)
  }

  return (
    <div ref={wrap} className="contents">
      <Frame
        game={GAP_HUNT}
        role={ROLE}
        session={huntSession}
        level={levelId}
        levelTitle={levelTitle}
        seed={seed}
        seedInPage={false}
        mode={mode}
        rev={rev}
        embedded={embedded}
        onFinish={onFinish}
        ledger={ledger}
        kit={kit}
        menu={menu}
        modeSwitch={modeSwitch}
        onCommand={(command, run) => {
          if (command !== 'unmark') return false
          const own = run.view.marks.length - run.view.marks.filter((mark) => mark.locked).length
          const index = own > 0 ? run.view.marks.length - 1 : -1
          if (run.done || run.view.phase !== 'mark' || index < 0) return false
          run.dispatch({ t: 'unmark', index })
          return true
        }}
        goal={(run) => {
          const words = copyOf(huntLevel(run.level, run.seed), GAP_WORD)
          return {
            aim: words.goal.aim,
            control: words.goal.controls,
            target: words.goal.beat,
            ends: words.goal.ends,
            met: run.done ? (run.score.passed === run.score.of ? (run.score.of === 1 ? 'The step passed.' : 'Every step passed.') : `${run.score.passed} of ${run.score.of} passed.`) : undefined,
          }
        }}
        diagram={(run) => (
          <Board
            run={run}
            held={held}
            drawing={drawing}
            onDrawing={setChosen}
            onLanes={(notes) => apply(run, fromLanes(run.view, notes, causeRuleOf(caseInPlay(run))))}
            onList={(actions) => apply(run, fromList(run.view, actions as readonly HuntAction[], causeRuleOf(caseInPlay(run))))}
          />
        )}
        legend={() => <HuntLegend />}
        dock={(run) => (
          <Controls
            run={run}
            drawing={drawing}
            notice={held.notice !== null && held.notice.turns === run.turns && held.at === run.view.at ? held.notice.why : null}
            onUnmark={(index) => {
              setHeld((now) => ({ ...now, notice: null }))
              run.dispatch({ t: 'unmark', index })
            }}
          />
        )}
        readout={(run) => <Readout key={run.view.at} view={run.view} />}
        result={(run, outcome) => (
          <Suspense fallback={<p role="status">Reading the run…</p>}>
            <Debrief run={run} outcome={outcome} next={next} onNext={onNext} embedded={embedded} gapWord={GAP_WORD} />
          </Suspense>
        )}
        mirror={(run) => <Mirror run={run} />}
        parts={partRows(levelId)}
        howTo={<HowTo levelId={levelId} />}
        titleBlock={{ model: "Model of a step loop's trace: CPU calls, kernels and copies", clock: 'Clock: ns of the trace, synthetic', leavesOut: <WorldCard /> }}
      />
    </div>
  )
}

/** The drawing of the step, with the marks the session holds. */
function Board({
  run,
  held,
  drawing,
  onDrawing,
  onLanes,
  onList,
}: {
  run: HuntRun
  held: Held
  drawing: Drawing
  onDrawing: (drawing: Drawing) => void
  onLanes: (next: Annotations) => void
  onList: (actions: readonly ListAction[]) => void
}) {
  const { view } = run
  const waiting = held.at === view.at ? held.waiting : NONE
  const sync = held.sync
  // A new object whenever the drawings must take the session's marks again: on a change of the session, and after a refusal (`sync`).
  const notes = useMemo(() => (sync >= 0 ? notesOf(view, waiting) : notesOf(view)), [view, waiting, sync])
  return (
    <Suspense
      fallback={
        <p className="es-hunt-wait" role="status">
          Drawing the step…
        </p>
      }
    >
      <View2D run={run} notes={notes} drawing={drawing} onDrawing={onDrawing} onLanes={onLanes} onList={onList} />
    </Suspense>
  )
}

const NONE: readonly Waiting[] = []

/** The four categories, each with its glyph, and where the traces come from. */
function HuntLegend() {
  return (
    <div className="es-hunt-legend">
      <Legend
        label="Legend: the categories of a step"
        entries={(['kernel', 'copy', 'cpu-gap', 'both-idle'] as const).map((category) => ({
          slot: slotOfCategory(category),
          word: (
            <>
              {categoryTerm(category)}
              <span className="es-hunt-legend__means">: {categoryMeaning(category)}</span>
            </>
          ),
        }))}
      />
      <p className="es-hunt-legend__note" data-hunt-source="">
        Every trace here is made by the course&apos;s model of the step loop. Traces captured from vLLM on real GPUs are not recorded yet.
      </p>
    </div>
  )
}

/** How to play: the level's own opening line, then the round, then the two levels that wait. */
function HowTo({ levelId }: { levelId: HuntLevelId }) {
  const words = copyOf(huntLevel(levelId, GAP_HUNT.levels.find((entry) => entry.id === levelId)?.practiceSeed ?? 0), GAP_WORD)
  return (
    <div className="flex flex-col gap-3" data-hunt-howto="">
      <p>
        <Words line={words.prompt} />
      </p>
      <ol className="list-decimal pl-5">
        <li>Read the goal line: it says what to find, the pass rule and when the level ends.</li>
        {levelId === 'read' ? (
          <li>Pick the launch call in the dock, then the kernel it started: the two carry one correlation id. On the lanes, X names the call at the cursor and M marks a span.</li>
        ) : levelId === 'graphs' ? (
          <li>Draw the replay at node level, count the kernels on the GPU lane inside the step, and commit the count.</li>
        ) : (
          <>
            <li>Guess first: which category takes the most of the step. The run answers it.</li>
            <li>
              Mark stretches of the step with a category. At a desk, on the lanes: K and J walk a lane&apos;s edges, M starts a mark and ends it, 1 to 4 give it a category. On a
              phone, pick a category for each stretch of the list.
            </li>
            <li>Name the cause of the largest gap: X on the lanes, or the cause list under the stretches. Then submit.</li>
          </>
        )}
        <li>At the end, the dock shows your marks against the reference&apos;s, stretch by stretch.</li>
      </ol>
      <section aria-label="Levels that wait" className="flex flex-col gap-2">
        {WAITING_LEVELS.map((waiting) => (
          <p key={waiting.id}>
            <strong>{waiting.title}.</strong> {waiting.line}
          </p>
        ))}
      </section>
    </div>
  )
}
