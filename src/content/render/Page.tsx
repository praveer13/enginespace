import type { ReactNode } from 'react'
import { PrimaryButton } from '@/design/components/PrimaryButton'
import { Label } from '@/design/components/Label'
import { TextLink } from '@/design/components/TextLink'
import { Sheet } from '@/design/components/Sheet'
import { useDocumentTitle } from '../load'
import './content.css'
import { kernelspaceLabel, kernelspaceTitle, kernelspaceUrl, titled } from './model'

/*
 * What the module page and the lesson page share (W0-T09): the head of a page, the two columns it lays out in, and the
 * tickets that stand in for it while it loads, when there is nothing at its address, and when it did not load. The head
 * is a breadcrumb, the page's name stamped as the `h1`, and its labels on tape. The columns are the printer's tape with the
 * page's facts, and the run of tickets that the printer has fed.
 */

/**
 * The page's id on a ticket's foot line (its head line, on a ticket with no title), for the eye. Every ticket of a page carries it,
 * so assistive tech skips it: the page's name and its breadcrumb give it once.
 */
export function Scope({ id }: { id: string }) {
  return <span aria-hidden="true">{id}</span>
}

export interface Crumb {
  to: string
  label: string
}

export interface PageHeaderProps {
  crumbs: readonly Crumb[]
  /** The place this page is, after the crumbs: it is not a link. */
  current: string
  title: string
  /** Short labels torn off the roll: the page's status, for one. */
  tapes?: readonly string[]
}

export function PageHeader({ crumbs, current, title, tapes = [] }: PageHeaderProps) {
  return (
    <header className="es-doc__header">
      <nav aria-label="Breadcrumb" className="es-doc__crumbs">
        <ol>
          {crumbs.map((crumb) => (
            <li key={crumb.to}>
              <TextLink to={crumb.to}>{crumb.label}</TextLink>
            </li>
          ))}
          <li aria-current="page">{current}</li>
        </ol>
      </nav>
      <h1 className="es-doc__title">{title}</h1>
      {tapes.length > 0 ? (
        <ul className="es-doc__tapes" aria-label="Status">
          {tapes.map((tape, at) => (
            <Label key={tape} as="li" tilt={at % 2 === 0 ? 'left' : 'right'}>
              {tape}
            </Label>
          ))}
        </ul>
      ) : null}
    </header>
  )
}

/** The page's facts on the printer's tape, then its tickets. On a wide screen the tape stands beside them. */
export function Columns({ side, children }: { side: ReactNode; children: ReactNode }) {
  return (
    <div className="es-doc__columns">
      <div className="es-doc__side">{side}</div>
      <div className="es-doc__tickets">{children}</div>
    </div>
  )
}

/** Links side by side, as a line of the printer's tape holds them. */
export function LinkRow({ children }: { children: ReactNode }) {
  return <span className="es-doc__refs">{children}</span>
}

/** What a page leans on: another module of this course (`tr1`), or a kernelspace lesson (`ks:T5.L7`) by title, linked out. */
export function RefLink({ to }: { to: string }) {
  if (!to.startsWith('ks:')) return <TextLink to={`/m/${to}`}>{to}</TextLink>
  const url = kernelspaceUrl(to)
  const title = kernelspaceTitle(to, true)
  const label = title === null ? kernelspaceLabel(to) : `“${title}” in kernelspace`
  return <span className="es-ks">{url === null ? label : <TextLink href={url}>{label}</TextLink>}</span>
}

export type NoticeProps =
  | { kind: 'loading'; title: string; ticket: string; what: string }
  | { kind: 'missing'; title: string; ticket: string; message: string; back: Crumb }
  | { kind: 'failed'; title: string; ticket: string; message: string }

/**
 * A page that has no content to show yet: still printing (the printer's dots and a status line), nothing at this address
 * (a blank ticket, and the way back), or failed (a red line, and a stub that reloads). The page's `h1` is there in each, so
 * a screen reader always has the page's name.
 */
export function PageNotice(props: NoticeProps) {
  const { title, ticket } = props
  // A page that is only printing keeps the route's own title; one that is missing or failed says so.
  useDocumentTitle(props.kind === 'loading' ? null : titled(title))
  return (
    <div className="es-doc">
      <h1 className="es-doc__title">{title}</h1>
      <div className="es-doc__tickets">
        {props.kind === 'loading' ? (
          <Sheet as="section" width="wide" head={ticket} state="loading" loadingLabel={`Printing the ${props.what}`} />
        ) : props.kind === 'missing' ? (
          <Sheet as="section" width="wide" head={ticket} state="empty" empty={props.message} stub={<PrimaryButton to={props.back.to}>{props.back.label}</PrimaryButton>} />
        ) : (
          <Sheet
            as="section"
            width="wide"
            head={ticket}
            state="error"
            error={props.message}
            stub={<PrimaryButton onClick={() => window.location.reload()}>Reload page</PrimaryButton>}
          />
        )}
      </div>
    </div>
  )
}
