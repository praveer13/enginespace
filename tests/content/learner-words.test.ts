/*
 * W2b-T129: words a learner reads in Test leads and module folds.
 * No rendered Test lead of any lesson and no rendered fold of any module page (including its notional-machine cards)
 * may match BUILD_LOG, hold a KC id, or hold a packages/sim/ path.
 */
import { describe, expect, test } from 'bun:test'
import type { CompiledCard, CompiledLesson, CompiledModule, ProseFlow, ProseInline } from '@es/schema'
import { groupSections } from '@/content/render/sections'
import { leavesOut, referenceParts } from '@/map/moduleWords'
import { compileContent } from '../../scripts/content/build.ts'
import { BUILD_LOG } from '../../scripts/content/pacing.ts'
import { repo } from './support.ts'

const KC_ID = /\btr(?:0|1|2|3|4|5a|5b|6|7|8)\.[a-z][a-z0-9-]+\b/g
const PKG_PATH = /\bpackages\/(?:sim|play|verify|ledger|schema)\/[^\s)]+/g

function inlineText(nodes: readonly ProseInline[]): string {
  return nodes
    .map((node) => {
      switch (node.type) {
        case 'text':
          return node.text
        case 'code':
          return node.text
        case 'em':
        case 'strong':
        case 'link':
          return inlineText(node.children)
        case 'claim':
        case 'tag':
        case 'ks':
          return ''
      }
    })
    .join('')
}

function flowText(flows: readonly ProseFlow[]): string {
  return flows
    .map((flow) => {
      switch (flow.type) {
        case 'heading':
        case 'paragraph':
          return inlineText(flow.children)
        case 'list':
          return flow.items.map(flowText).join('\n')
        case 'table':
          return [flow.head.map(inlineText).join(' '), ...flow.rows.map((row) => row.map(inlineText).join(' '))].join('\n')
        case 'code':
          return ''
      }
    })
    .join('\n')
}

function findingsIn(where: string, text: string): string[] {
  const out: string[] = []
  const buildLog = BUILD_LOG.exec(text)
  if (buildLog !== null) out.push(`${where}: BUILD_LOG "${buildLog[0]}"`)
  for (const m of text.matchAll(KC_ID)) out.push(`${where}: KC/lab id "${m[0]}"`)
  for (const m of text.matchAll(PKG_PATH)) out.push(`${where}: package path "${m[0]}"`)
  return out
}

describe('learner-visible Test leads and module folds (W2b-T129)', () => {
  const compiled = compileContent({ root: repo })
  const jsons = compiled.outputs.filter((o) => o.path.endsWith('.json')).map((o) => ({ path: o.path, data: JSON.parse(o.text) as unknown }))

  const lessons = jsons.filter((j) => j.path.includes('/lessons/')).map((j) => ({ path: j.path, lesson: j.data as CompiledLesson }))
  const modules = jsons
    .filter((j) => /(?:^|\/)modules\/[^/]+\.json$/.test(j.path))
    .map((j) => ({ path: j.path, module: j.data as CompiledModule }))
  const cards = new Map<string, CompiledCard>(
    jsons
      .filter((j) => j.path.includes('/cards/'))
      .map((j) => {
        const card = j.data as CompiledCard
        return [card.id, card] as const
      }),
  )

  test('no rendered Test lead of any lesson matches BUILD_LOG, holds a KC/lab id, or names a package path', () => {
    expect(lessons.length).toBeGreaterThanOrEqual(25)
    const found: string[] = []
    for (const { path, lesson } of lessons) {
      const sections = groupSections(lesson.blocks)
      for (const piece of sections.test.pieces) {
        if (piece.kind !== 'prose') continue
        found.push(...findingsIn(`${path} (Test)`, flowText(piece.flows)))
      }
    }
    expect(found).toEqual([])
  })

  test('no rendered module fold or notional-machine card matches BUILD_LOG, holds a KC/lab id, or names a package path', () => {
    expect(modules.length).toBeGreaterThanOrEqual(5)
    expect(cards.size).toBeGreaterThanOrEqual(6)
    const found: string[] = []
    for (const { path, module } of modules) {
      for (const part of referenceParts(module.blocks)) {
        if (part.kind === 'prose') {
          found.push(...findingsIn(`${path} (${part.title})`, flowText(part.flows)))
          for (const sub of part.subsections ?? []) {
            found.push(...findingsIn(`${path} (${sub.title})`, flowText(sub.flows)))
          }
        } else {
          const card = cards.get(part.id)
          if (card !== undefined && card.kind === 'notional-machine') {
            found.push(...findingsIn(`card:${card.id} (intro)`, flowText(card.intro)))
            found.push(...findingsIn(`card:${card.id} (models)`, flowText(card.models)))
            found.push(...findingsIn(`card:${card.id} (ignores)`, flowText(card.ignores)))
            found.push(...findingsIn(`card:${card.id} (calibrated)`, flowText(card.calibrated)))
          }
        }
      }
    }
    expect(found).toEqual([])
  })

  test('leavesOut uses plural verb for compound subjects such as TR8 benchmark card', () => {
    expect(leavesOut('The benchmark client and its numbers')).toBe('What the benchmark client and its numbers leave out')
  })
})
