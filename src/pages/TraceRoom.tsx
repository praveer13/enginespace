import { lazy, Suspense } from 'react'
import { useParams } from 'react-router'
import { Sheet } from '@/design/components/Sheet'
import { TextLink } from '@/design/components/TextLink'
import { SPECIMEN_TRACES, syntheticSeed } from '@/trace/ids'

/*
 * The Traces page (/trace-room and /trace-room/:trace; W2b-T102).
 *
 * Lists the synthetic traces made by the course's step-loop model and opens any `synthetic-<seed>` trace in the viewer.
 * SpecimenPage is loaded lazily so the route adds no static step-loop or viewer code to the front page's first-paint closure.
 */
const Specimen = lazy(() => import('@/trace/SpecimenPage'))

export function Component() {
  const { trace: traceId } = useParams()
  const seed = syntheticSeed(traceId)

  if (traceId !== undefined && seed !== null) {
    return (
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1>Traces</h1>
          <p className="text-text-2">
            <TextLink to="/trace-room">All traces</TextLink> · Practice only: made by the course&apos;s model, not a capture from a real engine.
          </p>
        </div>
        <Suspense fallback={<p>Loading the trace.</p>}>
          <Specimen id={traceId} seed={seed} />
        </Suspense>
      </div>
    )
  }

  if (traceId !== undefined) {
    return (
      <div className="flex flex-col gap-6">
        <h1>Traces</h1>
        <Sheet as="section" width="full" hole={false} title="No trace with that id">
          <p>Trace id: {traceId}</p>
          <p>
            This page opens synthetic traces from the course&apos;s model. Return to <TextLink to="/trace-room">Traces</TextLink> to pick one, or practice finding gaps in{' '}
            <TextLink to="/play/gap-hunt">Trace attribution</TextLink>.
          </p>
        </Sheet>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1>Traces</h1>
        <p className="max-w-prose text-text-1">
          Inspect step-by-step timelines of CPU calls, GPU kernels, copies, and waits. Open any trace below to zoom, move across time, and mark gaps on the lanes or in list mode.
        </p>
        <p className="max-w-prose text-text-2">
          Traces captured from a real engine are not recorded yet. Every trace on this page is made by the course&apos;s model, and is practice only.
        </p>
      </div>

      <section aria-labelledby="traces-list-heading" className="flex flex-col gap-4">
        <h2 id="traces-list-heading">Synthetic traces</h2>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 list-none p-0 m-0">
          {SPECIMEN_TRACES.map((entry) => (
            <li key={entry.id}>
              <Sheet as="article" width="full" hole={false} title={entry.title} titleAs="h3" foot={['synthetic', 'practice']}>
                <p className="text-text-2">{entry.summary}</p>
                <p>
                  <TextLink to={`/trace-room/${entry.id}`}>Open trace</TextLink>
                </p>
              </Sheet>
            </li>
          ))}
        </ul>
      </section>

      <nav aria-label="Related pages" className="flex flex-wrap gap-4 text-text-2">
        <TextLink to="/play/gap-hunt">Play Trace attribution</TextLink>
        <TextLink to="/play">All games</TextLink>
        <TextLink to="/m/tr3">TR3: Profiling and traces</TextLink>
      </nav>
    </div>
  )
}
