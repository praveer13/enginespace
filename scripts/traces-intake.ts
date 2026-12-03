/*
 * traces-intake (W2b-T38): takes one of the owner's reference traces from a GPU capture into public/traces/.
 *
 *   bun scripts/traces-intake.ts <trace.json[.gz]> [--forbid <word>]... [--name <file>] [--dated YYYY-MM-DD] [--dir <folder>] [--dry]
 *
 * It does five things and nothing else, in this order:
 *   1. reads the file as plain JSON or JSON inside gzip;
 *   2. sweeps every string in it (keys and values) for what a public trace never holds (ARCHITECTURE section 9.5): a host name, a user name,
 *      an absolute path, a UUID, an IP or MAC address, plus `--forbid` names (the pod's host name and user name from the runbook). A finding
 *      stops the intake, naming where and what kind without printing the text;
 *   3. parses it as `enginespace/trace@1`, requires rule T1 metadata (engine, version, GPU, capture time), and refuses any trace marked
 *      synthetic (`meta.synthetic` or `meta.source === 'synthetic'`);
 *   4. runs the site's own `traceChecks` (structure, T2 to T5, each over at least one span/window), verifies at least one step window, and
 *      checks T7 (every step window's attribution partitions its window to the ns);
 *   5. copies the file, byte for byte, into the target folder and appends its entry (file, SHA-256, dated, engine, version, gpu, steps, spans)
 *      to `manifest.json`.
 *
 * A reference trace is never edited, so the intake never overwrites a file and never lists one SHA-256 twice.
 *
 * Exit status: 0 when the trace was taken in (or, with --dry, would be), 1 when it was refused, 2 for a usage error.
 */
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { gunzipSync } from 'node:zlib'
import { traceSchema } from '../packages/schema/trace'
import { attributeSteps, decodeTrace, stepWindows, traceChecks } from '../packages/sim/trace'
import { literalsOf, sweepBundle } from './fixtures-intake'

export const TRACES_DIR = path.join(import.meta.dirname, '..', 'public', 'traces')

const SCHEMA = 'enginespace/reference-traces@1'

export interface TraceManifestEntry {
  file: string
  sha256: string
  dated: string
  engine: string
  version: string
  gpu: string
  steps: number
  spans: number
}

interface TraceManifest {
  schema: string
  traces: TraceManifestEntry[]
}

export class Refused extends Error {}

function readManifestFile(dir: string): TraceManifest {
  const file = path.join(dir, 'manifest.json')
  if (!existsSync(file)) return { schema: SCHEMA, traces: [] }
  const parsed = JSON.parse(readFileSync(file, 'utf8')) as Partial<TraceManifest>
  if (parsed.schema !== SCHEMA || !Array.isArray(parsed.traces)) throw new Refused(`${file} is not a reference-traces manifest`)
  return parsed as TraceManifest
}

const slug = (text: string): string =>
  text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word !== '')
    .join('-')

/** `vllm`, `0.33.0`, `NVIDIA GeForce RTX 4090` give `vllm-0-33-0-rtx-4090.trace.json` (or `.gz`). */
export function traceFileName(engine: string, version: string, gpu: string, gzipped: boolean): string {
  const gpuWords = gpu
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word !== '' && word !== 'nvidia' && word !== 'geforce')
  const parts = [slug(engine), slug(version), gpuWords.join('-')].filter((part) => part !== '')
  return `${parts.join('-')}.trace.json${gzipped ? '.gz' : ''}`
}

export interface Options {
  readonly forbid?: readonly string[]
  readonly name?: string
  readonly dated?: string
  readonly dir?: string
  readonly dry?: boolean
  /** The names of the computer running the intake. Tests give invented ones. */
  readonly machine?: { host?: string; user?: string; home?: string }
}

export interface Taken {
  readonly entry: TraceManifestEntry
  readonly written: boolean
}

function readTraceText(bytes: Buffer): { text: string; gzipped: boolean } {
  const gzipped = bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b
  if (!gzipped) return { text: bytes.toString('utf8'), gzipped: false }
  try {
    return { text: gunzipSync(bytes).toString('utf8'), gzipped: true }
  } catch {
    throw new Refused('the file starts with gzip bytes but could not be decompressed')
  }
}

/** Takes the trace at `source` in. Throws `Refused`, with the reason as one sentence per line, when it must not go in. */
export function intake(source: string, options: Options = {}): Taken {
  const dir = options.dir ?? TRACES_DIR
  const bytes = readFileSync(source)
  const { text, gzipped } = readTraceText(bytes)

  let document: unknown
  try {
    document = JSON.parse(text)
  } catch {
    throw new Refused('the file is not valid JSON: a trace is what `enginespace trace export` wrote, a trace@1 JSON file')
  }

  const findings = sweepBundle(document, literalsOf(options.forbid ?? [], options.machine))
  if (findings.length > 0) {
    const shown = findings.slice(0, 10).map((finding) => `  ${finding.kind} at ${finding.at || '/'}`)
    const more = findings.length > shown.length ? [`  and ${findings.length - shown.length} more`] : []
    throw new Refused(['the trace holds what a public trace never holds, so it is not taken in:', ...shown, ...more].join('\n'))
  }

  const parsed = traceSchema.safeParse(document)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    throw new Refused(`the file is not a trace of enginespace/trace@1: ${issue?.message ?? 'schema'} at /${issue?.path.join('/') ?? ''}`)
  }

  let trace
  try {
    trace = decodeTrace(text)
  } catch (error) {
    throw new Refused(`the trace failed to decode: ${error instanceof Error ? error.message : String(error)}`)
  }

  const { meta } = trace
  if (meta.synthetic || meta.source === 'synthetic') {
    throw new Refused('the trace says it is synthetic, and a synthetic trace never goes under public/traces/')
  }
  const missingMeta = (['engine', 'version', 'gpu', 'capturedAt'] as const).filter((key) => !meta[key])
  if (missingMeta.length > 0) {
    throw new Refused(`rule T1 metadata missing: the trace does not name its ${missingMeta.join(', ')}`)
  }

  const spans = trace.spans.track.length
  if (spans === 0) throw new Refused('the trace has no spans: a capture of no work is no capture')

  const windows = stepWindows(trace)
  if (windows.length === 0) throw new Refused('the trace has no step window (it needs at least two marks named step)')

  const checks = traceChecks(trace)
  const failed = checks.filter((check) => !check.pass)
  if (failed.length > 0) {
    const lines = failed.map((check) => `  ${check.id} (${check.title}): ${check.detail}`)
    throw new Refused(['traceChecks refused the trace:', ...lines].join('\n'))
  }
  const emptyCheck = checks.find((check) => check.checked === 0)
  if (emptyCheck !== undefined) {
    throw new Refused(`traceChecks ${emptyCheck.id} checked 0 items: a check over nothing is not a pass`)
  }

  const attributions = attributeSteps(trace)
  const badWindow = attributions.findIndex((w) => w.gpuBusyNs + w.cpuGapNs + w.bothIdleNs !== w.windowNs)
  if (badWindow >= 0) {
    throw new Refused(`T7 failed on window ${badWindow}: GPU-busy + CPU-gap + both-idle did not equal the window`)
  }

  const engine = meta.engine as string
  const version = meta.version as string
  const gpu = meta.gpu as string
  const capturedAt = meta.capturedAt as string
  const dated = options.dated ?? capturedAt.slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dated)) throw new Refused('the date is not YYYY-MM-DD')

  const file = options.name ?? traceFileName(engine, version, gpu, gzipped)
  if (!/^[a-z0-9][a-z0-9._-]*\.trace\.json(?:\.gz)?$/.test(file)) {
    throw new Refused(`"${file}" is not a trace file name (lower-case letters, digits, dots, dashes and underscores, ending .trace.json or .trace.json.gz)`)
  }

  const entry: TraceManifestEntry = {
    file,
    sha256: createHash('sha256').update(bytes).digest('hex'),
    dated,
    engine,
    version,
    gpu,
    steps: windows.length,
    spans,
  }

  const manifest = readManifestFile(dir)
  const same = manifest.traces.find((other) => other.sha256 === entry.sha256)
  if (same) throw new Refused(`this exact file is already in the manifest (${same.file})`)
  if (manifest.traces.some((other) => other.file === file) || existsSync(path.join(dir, file))) {
    throw new Refused(`${file} exists, and a reference trace is never edited: give a different trace another name with --name`)
  }

  if (options.dry) return { entry, written: false }
  mkdirSync(dir, { recursive: true })
  copyFileSync(source, path.join(dir, file))
  manifest.traces.push(entry)
  writeFileSync(path.join(dir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`)
  return { entry, written: true }
}

const USAGE = 'usage: bun scripts/traces-intake.ts <trace.json[.gz]> [--forbid <word>]... [--name <file>] [--dated YYYY-MM-DD] [--dir <folder>] [--dry]'

/** Runs the command line `argv` (without the program and script) and returns the exit status. */
export function main(argv: readonly string[], print: (line: string) => void = console.log, fail: (line: string) => void = console.error): number {
  const forbid: string[] = []
  const options: { name?: string; dated?: string; dir?: string; dry?: boolean } = {}
  const files: string[] = []
  for (let i = 0; i < argv.length; i++) {
    const argument = argv[i] as string
    const value = (): string | undefined => argv[++i]
    if (argument === '--dry') options.dry = true
    else if (argument === '--forbid') {
      const word = value()
      if (word === undefined) return usage(fail)
      forbid.push(word)
    } else if (argument === '--name' || argument === '--dated' || argument === '--dir') {
      const given = value()
      if (given === undefined) return usage(fail)
      options[argument.slice(2) as 'name' | 'dated' | 'dir'] = given
    } else if (argument.startsWith('--')) return usage(fail, `unknown argument "${argument}"`)
    else files.push(argument)
  }
  if (files.length !== 1) return usage(fail)
  try {
    const { entry, written } = intake(files[0] as string, { ...options, forbid })
    print(`${written ? 'took in' : 'would take in'} ${entry.file}: ${entry.engine} ${entry.version} on ${entry.gpu}, ${entry.steps} steps, ${entry.spans} spans, dated ${entry.dated}, sha256 ${entry.sha256}`)
    return 0
  } catch (e) {
    if (e instanceof Refused) {
      fail(`traces-intake: ${e.message}`)
      return 1
    }
    fail(`traces-intake: ${e instanceof Error ? e.message : String(e)}`)
    return 1
  }
}

function usage(fail: (line: string) => void, why?: string): number {
  fail(why ? `traces-intake: ${why}\n${USAGE}` : USAGE)
  return 2
}

if (import.meta.main) process.exitCode = main(process.argv.slice(2))
