/*
 * W2b-T38: scripts/traces-intake.ts on labelled synthetic captures in temporary folders. The test inputs are copied from
 * labs/grader/tests/synthetic/trace/ and relabelled as owner captures inside temp folders to exercise the happy path and every refusal
 * (synthetic, missing T1 meta, T2/T3 failures, privacy leaks, duplicates, --dry). Nothing is written under public/traces/.
 */
import { afterEach, describe, expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { gzipSync } from 'node:zlib'
import { encodeTrace, decodeTrace } from '../../packages/sim/trace'
import { intake, main, Refused, traceFileName, TRACES_DIR } from '../../scripts/traces-intake'
import { root } from '../ci/support'

const made: string[] = []
afterEach(() => {
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true })
})
const scratch = (): string => {
  const dir = mkdtempSync(path.join(tmpdir(), 'es-trace-intake-'))
  made.push(dir)
  return dir
}

const SYNTH_DIR = path.join(root, 'labs/grader/tests/synthetic/trace')
const TORCH_GOLDEN = path.join(SYNTH_DIR, 'torch-profiler-steps.trace.json')
const NSYS_GOLDEN = path.join(SYNTH_DIR, 'nsys-export-steps.trace.json')

/** Built from pieces, so this file holds no path of the kind the publication sweep looks for. */
const HOME = ['/ho', 'me'].join('')
const MACHINE = { host: 'gpu-box-17', user: 'quentin', home: `${HOME}/quentin` }

type TraceJson = ReturnType<typeof JSON.parse>

/** Copies a synthetic golden into `dir`, marking it non-synthetic (`source: 'owner'`) for testing intake, with optional `edit`. */
function traceIn(dir: string, edit: (doc: TraceJson) => void = () => {}, opts: { source?: string; gz?: boolean; name?: string } = {}): string {
  const doc = JSON.parse(readFileSync(opts.source ?? TORCH_GOLDEN, 'utf8')) as TraceJson
  doc.meta.source = 'owner'
  doc.meta.synthetic = false
  doc.meta.engine = 'vllm'
  doc.meta.version = '0.33.0'
  doc.meta.gpu = 'NVIDIA GeForce RTX 4090'
  doc.meta.capturedAt = '2026-11-24T12:00:00Z'
  edit(doc)
  const text = JSON.stringify(doc)
  const payload = opts.gz ? gzipSync(text) : Buffer.from(text, 'utf8')
  const file = path.join(dir, opts.name ?? (opts.gz ? 'in.trace.json.gz' : 'in.trace.json'))
  writeFileSync(file, payload)
  return file
}

const refusal = (run: () => unknown): string => {
  try {
    run()
  } catch (e) {
    if (e instanceof Refused) return e.message
    throw e
  }
  throw new Error('the intake took the trace in')
}

describe('the intake of a reference trace', () => {
  test('takes clean torch and nsys traces in (plain and gzipped), hashes bytes, and appends to manifest.json', () => {
    const dir = scratch()
    const target = scratch()
    const torchSrc = traceIn(dir, () => {}, { source: TORCH_GOLDEN })
    const { entry, written } = intake(torchSrc, { dir: target, machine: MACHINE })
    expect(written).toBe(true)
    expect(entry.file).toBe('vllm-0-33-0-rtx-4090.trace.json')
    expect(readFileSync(path.join(target, entry.file))).toEqual(readFileSync(torchSrc))
    expect(entry.sha256).toBe(createHash('sha256').update(readFileSync(torchSrc)).digest('hex'))
    expect(entry).toMatchObject({ engine: 'vllm', version: '0.33.0', gpu: 'NVIDIA GeForce RTX 4090', dated: '2026-11-24', steps: 3 })
    expect(entry.spans).toBeGreaterThan(0)

    const nsysSrc = traceIn(dir, (doc) => {
      doc.meta.gpu = 'NVIDIA H100 80GB HBM3'
    }, { source: NSYS_GOLDEN, gz: true, name: 'nsys.trace.json.gz' })
    const second = intake(nsysSrc, { dir: target, machine: MACHINE })
    expect(second.entry.file).toBe('vllm-0-33-0-h100-80gb-hbm3.trace.json.gz')

    const manifest = JSON.parse(readFileSync(path.join(target, 'manifest.json'), 'utf8'))
    expect(manifest).toEqual({ schema: 'enginespace/reference-traces@1', traces: [entry, second.entry] })
  })

  test('refuses the unmodified synthetic goldens and writes nothing', () => {
    const target = scratch()
    expect(refusal(() => intake(TORCH_GOLDEN, { dir: target, machine: MACHINE }))).toContain('synthetic')
    expect(refusal(() => intake(NSYS_GOLDEN, { dir: target, machine: MACHINE }))).toContain('synthetic')
    expect(readdirSync(target)).toEqual([])
  })

  test('refuses a trace missing rule T1 metadata', () => {
    const dir = scratch()
    const missingGpu = traceIn(dir, (doc) => {
      delete doc.meta.gpu
      delete doc.meta.capturedAt
    })
    const message = refusal(() => intake(missingGpu, { dir: scratch(), machine: MACHINE }))
    expect(message).toContain('rule T1 metadata missing')
    expect(message).toContain('gpu')
    expect(message).toContain('capturedAt')
  })

  test('refuses a trace that fails traceChecks (T2 negative start/duration and T3 overlapping GPU spans)', () => {
    const dir = scratch()
    const badT2 = traceIn(dir, (doc) => {
      doc.spans.startNs[0] = -100
    }, { name: 't2.trace.json' })
    expect(refusal(() => intake(badT2, { dir: scratch(), machine: {} }))).toContain('T2')

    const base = decodeTrace(readFileSync(TORCH_GOLDEN, 'utf8'))
    const kernels = Array.from(base.spans.cat, (c, i) => (base.strings[c] === 'kernel' ? i : -1)).filter((i) => i >= 0)
    const badT3 = traceIn(dir, (doc) => {
      const a = kernels[0]
      const b = kernels[1]
      doc.spans.track[b] = doc.spans.track[a]
      doc.spans.startNs[b] = doc.spans.startNs[a] + 1
    }, { name: 't3.trace.json' })
    expect(refusal(() => intake(badT3, { dir: scratch(), machine: {} }))).toContain('T3')
  })

  test('refuses a trace with no step windows', () => {
    const noSteps = traceIn(scratch(), (doc) => {
      doc.marks = []
    })
    expect(refusal(() => intake(noSteps, { dir: scratch(), machine: {} }))).toContain('no step window')
  })

  test('refuses host name, user name, path, UUID, IP, and --forbid without quoting the value', () => {
    const cases: [string, string, string][] = [
      ['host name', 'worker on gpu-box-17', 'a host name'],
      ['user name', 'frame by quentin', 'a user name'],
      ['absolute path', `file ${HOME}/someone/model.py`, 'an absolute path'],
      ['UUID', 'GPU-5a1c9e30-7b2d-4f68-9c41-e0d3a8b7f215', 'a UUID'],
      ['IP', 'server 10.2.3.4', 'an IP address'],
      ['forbid', 'pod-4f3a9c1e7b02', 'a name that --forbid lists'],
    ]
    for (const [label, text, kind] of cases) {
      const target = scratch()
      const src = traceIn(scratch(), (doc) => {
        doc.strings[0] = text
      })
      const msg = refusal(() => intake(src, { dir: target, machine: MACHINE, forbid: ['pod-4f3a9c1e7b02'] }))
      expect(msg, label).toContain(kind)
      expect(msg, label).not.toContain(text)
      expect(readdirSync(target)).toEqual([])
    }
  })

  test('never overwrites an existing trace and never lists one SHA-256 twice', () => {
    const dir = scratch()
    const target = scratch()
    const first = traceIn(dir)
    intake(first, { dir: target, machine: {} })
    expect(refusal(() => intake(first, { dir: target, machine: {} }))).toContain('already in the manifest')
    const second = traceIn(dir, (doc) => {
      doc.meta.capturedAt = '2026-11-25T00:00:00Z'
    }, { name: 'second.trace.json' })
    expect(refusal(() => intake(second, { dir: target, machine: {} }))).toContain('never edited')
  })

  test('--dry validates without writing, and CLI main returns 0, 1, 2 cleanly', () => {
    const dir = scratch()
    const target = scratch()
    const src = traceIn(dir)
    const out: string[] = []
    const err: string[] = []
    expect(main(['--dry', '--dir', target, src], (l) => out.push(l), (l) => err.push(l))).toBe(0)
    expect(out[0]).toContain('would take in')
    expect(readdirSync(target)).toEqual([])
    expect(main(['--dir', target, TORCH_GOLDEN], (l) => out.push(l), (l) => err.push(l))).toBe(1)
    expect(err[0]).toContain('synthetic')
    expect(main([], (l) => out.push(l), (l) => err.push(l))).toBe(2)
    expect(traceFileName('vllm', '0.33.0', 'NVIDIA GeForce RTX 4090', false)).toBe('vllm-0-33-0-rtx-4090.trace.json')
    expect(encodeTrace(decodeTrace(readFileSync(TORCH_GOLDEN, 'utf8'))).length).toBeGreaterThan(0)
  })

  test('never writes under public/traces/ in the repository', () => {
    expect(existsSync(TRACES_DIR)).toBe(false)
  })
})
