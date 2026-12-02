import { useContext, useEffect, useId } from 'react'
import { drawInBand } from '@es/play'
import type { Category, Mark } from '@es/sim/trace'
import { spanView } from '@es/sim/trace'
import { copyOf } from '@es/play/gap-hunt/copy'
import { caseOf } from '@es/play/gap-hunt/engine'
import { PASS_PERCENT } from '@es/play/gap-hunt/score'
import { huntLevel, huntSession } from '@es/play/gap-hunt/session'
import { HUNT_CATEGORY_ORDER } from '@es/play/gap-hunt/types'
import type { HuntAction, HuntState } from '@es/play/gap-hunt/types'
import { Button } from '@/design/components/Button'
import { PrimaryButton } from '@/design/components/PrimaryButton'
import { TextLink } from '@/design/components/TextLink'
import { useBest } from '@/games/kit/best'
import { Debrief as Result } from '@/games/kit/Debrief'
import { LessonRunContext } from '@/games/kit/lessonRun'
import { MirrorTable, type MirrorColumn, type MirrorRow } from '@/games/kit/MirrorTable'
import { verdictOf } from '@/games/kit/verdict'
import { formatReadout } from '@/design/format'
import { CATEGORY_WORDS } from '@/trace/marks'
import { SlotGlyph } from '@/trace/SlotGlyph'
import { slotOfCategory } from '@/trace/words'
import type { HuntOutcome, HuntRun } from './types'

/*
 * Trace attribution's result (GAMES.md §6, "Core loop", step 5): the kit's debrief, filled. The verdict from the grade, the one sentence
 * the session's debrief makes (the largest stretch attributed wrongly, or the cause, with the numbers of this run), the ways on, then the
 * reference laid over the learner's marks, a step at a time: two bars of the step, the reference's categories over the learner's, and a
 * table of what each step scored. The reference is read only here, once the run is over.
 */

export interface DebriefProps {
  run: HuntRun
  outcome: HuntOutcome
  next: { id: string; title: string } | null
  onNext: () => void
  embedded?: boolean
  /** The form's word (`GAP_WORD` of src/copy/terms.ts), which the game's page passes: the terms table is in the page's own chunk. */
  gapWord: string
}

/*
 * The result is a chunk of its own, loaded when a run ends, and it imports nothing that only the game's own chunk holds (the build would
 * fold the game's page into a chunk the result shares): so it says its numbers, its code spans and the categories' names itself, as Text.tsx
 * and words.ts do.
 */
const Ns = ({ value }: { value: number }) => <span className="font-numeric">{formatReadout(value)}</span>

function Words({ line }: { line: string }) {
  return (
    <>
      {line.split('`').map((text, i) => (i % 2 === 1 ? <code key={i}>{text}</code> : <span key={i}>{text}</span>))}
    </>
  )
}

const termOf = (category: Category, gapWord: string): string => (category === 'cpu-gap' ? gapWord : CATEGORY_WORDS[category].term)

/** The state the record ends on, replayed through the session: every step's marks and cause, as they were submitted. */
function finalState(outcome: HuntOutcome): HuntState {
  let state = huntSession.init(huntSession.level(outcome.record.level, outcome.record.seed))
  for (const action of outcome.record.actions) state = huntSession.reduce(state, action as HuntAction)
  return state
}

/** What the marks say of each ns: one category, none, or more than one, as pieces of the window. */
type Got = Category | 'none' | 'many'
interface Piece {
  readonly fromNs: number
  readonly toNs: number
  readonly got: Got
}

function piecesOf(fromNs: number, toNs: number, marks: readonly Mark[]): Piece[] {
  const cuts = new Set<number>([fromNs, toNs])
  for (const m of marks) for (const p of [m.fromNs, m.toNs]) if (p > fromNs && p < toNs) cuts.add(p)
  const points = [...cuts].sort((a, b) => a - b)
  const out: Piece[] = []
  for (let i = 0; i + 1 < points.length; i++) {
    const here = new Set<Category>()
    for (const m of marks) if (m.fromNs <= points[i] && points[i] < m.toNs) here.add(m.category)
    const got: Got = here.size === 0 ? 'none' : here.size > 1 ? 'many' : [...here][0]
    const last = out[out.length - 1]
    if (last !== undefined && last.got === got) out[out.length - 1] = { ...last, toNs: points[i + 1] }
    else out.push({ fromNs: points[i], toNs: points[i + 1], got })
  }
  return out
}

/** One bar of a step: each piece as wide as its share of the step, in its category's colour and with its glyph where there is room. */
function Bar({ label, pieces, fromNs, toNs }: { label: string; pieces: readonly Piece[]; fromNs: number; toNs: number }) {
  const span = toNs - fromNs
  return (
    <div className="es-hunt-bar">
      <span className="es-hunt-bar__label">{label}</span>
      <span className="es-hunt-bar__track" aria-hidden="true">
        {pieces.map((piece) => {
          const share = (100 * (piece.toNs - piece.fromNs)) / span
          const cat = piece.got === 'none' || piece.got === 'many' ? null : piece.got
          return (
            <span
              key={`${piece.fromNs}-${piece.toNs}`}
              className="es-hunt-bar__piece"
              data-got={piece.got}
              style={{ width: `${share}%`, ...(cat === null ? {} : { background: `var(--es-cat-${slotOfCategory(cat)})` }) }}
            >
              {cat !== null && share >= 7 ? <SlotGlyph slot={slotOfCategory(cat)} size="0.8em" /> : null}
            </span>
          )
        })}
      </span>
    </div>
  )
}

const columnsOf = (gap: boolean): readonly MirrorColumn[] => [
  { key: 'step', head: 'Step' },
  gap ? { key: 'right', head: 'Your gap, edge to edge' } : { key: 'right', head: 'In the right category', numeric: true },
  { key: 'cause', head: 'Your cause' },
  { key: 'reference', head: "The reference's cause" },
  { key: 'passed', head: 'Passed' },
]

/** The learner's best on this level, from the ledger's runs of it. Rendered only on a page that has a ledger. */
function Best({ level }: { level: string }) {
  const best = useBest('gap-hunt', level)
  if (best === null) return null
  return (
    <>
      {' '}
      Your best score on this level: <span className="font-numeric">{best.score.toFixed(2)}</span>, the share of its steps passed (
      <span className="font-numeric">{best.runs}</span> {best.runs === 1 ? 'run' : 'runs'} kept).
    </>
  )
}

export function Debrief({ run, outcome, next, onNext, embedded = false, gapWord }: DebriefProps) {
  const categoryTerm = (category: Category): string => termOf(category, gapWord)
  const againId = useId()
  const { debrief, grade } = outcome
  const level = huntLevel(outcome.record.level, outcome.record.seed)
  const words = copyOf(level, gapWord)
  // A practice run on new numbers plays three new steps, and is still practice: only a graded run has a verdict on its pass rule.
  const verdict = verdictOf(grade, level.graded && run.mode === 'graded')
  const state = finalState(outcome)
  const newNumbers = () => run.restart(drawInBand(huntSession, level.id, crypto.getRandomValues(new Uint32Array(1))[0]))

  const lesson = useContext(LessonRunContext)
  const onward = lesson?.onward ?? null
  const lessonReveal = lesson !== null && lesson.reveal !== null && lesson.reveal !== undefined
  const showsReveal = lesson?.showsReveal
  useEffect(() => {
    if (!lessonReveal || showsReveal === undefined) return
    showsReveal(true)
    return () => showsReveal(false)
  }, [lessonReveal, showsReveal])

  const primary =
    onward !== null ? (
      <PrimaryButton onClick={() => onward.select()}>{onward.label}</PrimaryButton>
    ) : next !== null ? (
      <PrimaryButton onClick={onNext}>{`Next level: ${next.title}`}</PrimaryButton>
    ) : embedded ? null : (
      <TextLink to="/map">Open the course</TextLink>
    )

  const partitions = level.id === 'gap' || level.id === 'attribute'
  const passed = state.runs.filter((r) => r.result?.passed === true).length
  const rows: MirrorRow[] = partitions
    ? state.runs.map((r, i) => {
        const c = caseOf(level, i)
        const gap = c.split.largestGap
        const result = r.result
        return {
          id: `step-${i}`,
          cells: {
            step: <span className="font-numeric">{i + 1}</span>,
            right:
              level.id === 'gap' ? (
                result !== null && result.problems === 0 ? 'yes' : 'no'
              ) : result === null || result.scoredNs === 0 ? (
                '–'
              ) : (
                <>
                  <span className="font-numeric">{Math.floor((100 * result.rightNs) / result.scoredNs)}</span>% of <Ns value={result.scoredNs} /> ns
                </>
              ),
            cause: r.cause === null ? 'none' : <code>{spanView(c.hunt.trace, r.cause).name}</code>,
            reference: gap === null || gap.cause < 0 ? 'none' : <code>{spanView(c.hunt.trace, gap.cause).name}</code>,
            passed: result?.passed === true ? 'yes' : 'no',
          },
        }
      })
    : []

  return (
    <Result
      className="es-hunt-debrief"
      verdict={verdict}
      sentence={<Words line={debrief.sentence} />}
      actions={
        <>
          {primary}
          <Button variant="quiet" aria-describedby={againId} onClick={() => (run.mode === 'graded' ? newNumbers() : run.restart())}>
            Run again
          </Button>
          <Button variant="quiet" onClick={newNumbers}>
            New numbers
          </Button>
        </>
      }
    >
      <div className="es-hunt-debrief__body" data-hunt-debrief="">
        <p id={againId} data-run-again="">
          <strong>Run again:</strong>{' '}
          {partitions ? (
            <>
              {passed} of {state.runs.length} {state.runs.length === 1 ? 'step' : 'steps'} passed.
            </>
          ) : level.id === 'graphs' ? (
            <>the same replay, counted again.</>
          ) : (
            <>the same step, read again.</>
          )}
          {run.ledger ? <Best level={level.id} /> : null}
        </p>
        {partitions
          ? state.runs.map((r, i) => {
              const c = caseOf(level, i)
              const guess = r.guess === null ? null : HUNT_CATEGORY_ORDER[r.guess]
              const most = HUNT_CATEGORY_ORDER[c.largest]
              return (
                <section key={i} className="es-hunt-overlay" aria-label={state.runs.length > 1 ? `Step ${i + 1}` : 'The step'} data-hunt-overlay={i}>
                  {state.runs.length > 1 ? <h4 className="es-hunt-overlay__title">Step {i + 1}</h4> : null}
                  <p data-hunt-guess-reveal="">
                    Your guess: {guess === null ? 'none' : <strong>{categoryTerm(guess)}</strong>}. The most ns of this step: <strong>{categoryTerm(most)}</strong>,{' '}
                    <Ns value={c.byCategory[c.largest]} /> of <Ns value={c.toNs - c.fromNs} /> ns.
                  </p>
                  <Bar label="The reference" pieces={piecesOf(c.fromNs, c.toNs, c.split.marks)} fromNs={c.fromNs} toNs={c.toNs} />
                  <Bar label="Yours" pieces={piecesOf(c.fromNs, c.toNs, r.marks)} fromNs={c.fromNs} toNs={c.toNs} />
                </section>
              )
            })
          : null}
        {partitions ? (
          <p className="es-hunt-debrief__note">
            Each bar is the step, from its start to its end. A blank stretch of yours is one no mark covered; a striped one is covered by marks of two categories.
          </p>
        ) : null}
        {words.passRule !== undefined ? (
          <p>
            <strong>The pass rule:</strong> <Words line={words.passRule} />
            {level.id === 'attribute' ? " The share is of the step's ns, so a stretch you left unmarked counts against it." : null}
          </p>
        ) : words.practiceRule !== undefined ? (
          <p>
            <strong>In practice:</strong> <Words line={words.practiceRule} />
          </p>
        ) : null}
        {rows.length > 0 ? (
          <MirrorTable
            head="Steps"
            caption={level.id === 'gap' ? 'Each step: whether your marks ran from one edge of its largest gap to the other, and the cause' : `Each step: the share of its ns you put in the right category (the bar is ${PASS_PERCENT}%), and the cause`}
            columns={columnsOf(level.id === 'gap')}
            rows={rows}
          />
        ) : null}
      </div>
    </Result>
  )
}
