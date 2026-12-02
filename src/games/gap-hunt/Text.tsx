import { formatReadout } from '@/design/format'

/** A number of ns as the page prints it: digits grouped, in the numeric face. */
export const Ns = ({ value }: { value: number }) => <span className="font-numeric">{formatReadout(value)}</span>

/** A line with code spans in backticks, set as code. */
export function Words({ line }: { line: string }) {
  return (
    <>
      {line.split('`').map((text, i) => (i % 2 === 1 ? <code key={i}>{text}</code> : <span key={i}>{text}</span>))}
    </>
  )
}
