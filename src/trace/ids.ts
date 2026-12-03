/*
 * The ids of the specimen tapes (WORLD §3.5): `/trace-room/synthetic-<seed>` is the step-loop model's night for that seed. A page
 * reads them to know whether it has a tape to show, so they live apart from the model that makes it, and the page's own chunk stays
 * small until a tape is asked for.
 */
import type { Seed } from '@es/sim/core'

const SYNTHETIC_ID = /^synthetic-(\d{1,10})$/

/** The seed a trace id names (`synthetic-7`), or null for any other id. */
export function syntheticSeed(id: string | undefined): Seed | null {
  const match = id === undefined ? null : SYNTHETIC_ID.exec(id)
  if (match === null) return null
  const seed = Number(match[1])
  return seed <= 0xffff_ffff ? seed : null
}

export const syntheticId = (seed: Seed): string => `synthetic-${seed}`

/** The synthetic traces listed on /trace-room, each made by the course's step-loop model (practice only). */
export interface SpecimenEntry {
  readonly seed: Seed
  readonly id: string
  readonly title: string
  readonly summary: string
}

export const SPECIMEN_TRACES: readonly SpecimenEntry[] = [
  {
    seed: 7,
    id: 'synthetic-7',
    title: 'Steady-state decode step (seed 7)',
    summary: 'CPU scheduling and preparation beside GPU forward kernels on a steady decode run.',
  },
  {
    seed: 11,
    id: 'synthetic-11',
    title: 'Mixed prefill and decode steps (seed 11)',
    summary: 'Longer prefill work followed by shorter decode turns, showing where gaps open between kernels.',
  },
  {
    seed: 23,
    id: 'synthetic-23',
    title: 'Small-batch decode run (seed 23)',
    summary: 'Short GPU forwards where host work dominates the gap between consecutive kernels.',
  },
]
