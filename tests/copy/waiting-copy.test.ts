/*
 * W2b-T129 (WAIT): no rendered route of e2e/routes.ts holds "owner", a task/decision id, or a bare level id in waiting copy.
 * Also checks waiting-state components (KeysWaiting, Request path WorldCard, UNBUILT) directly so every waiting state
 * explains what is missing in plain words without build vocabulary.
 */
import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup, renderToString } from 'react-dom/server'
import { createStaticHandler, createStaticRouter, StaticRouterProvider } from 'react-router'
import { GAMES } from '@es/play'
import { routes } from '@/routes'
import { KeysWaiting } from '@/games/loop/KeysWaiting'
import { WorldCard as FloorCard } from '@/games/engine-floor/Card'
import { UNBUILT } from '@/unbuilt/copy'
import { PR_ROUTES, W1_LEVEL_PAGES, W1_ROUTES, W2_ROUTES } from '../../e2e/routes.ts'

const ALL_ROUTES = [...new Set([...PR_ROUTES, ...W1_ROUTES, ...W2_ROUTES, ...W1_LEVEL_PAGES])]

const OWNER_WORD = /\bowner(?:'s|’s|s)?\b/gi
const TASK_ID = /\b(?:W\d+[a-z]?-T\d+|R-T\d+|D-\d{2,3}|Q-\d+|O-\d+)\b/g
const PINNED_BUILD = /\bpinned\s+(?:traces?|code|source|runner)\b/gi

/** Strips tags and scripts/styles to read the visible text of rendered HTML. */
function visibleText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()
}

async function renderRoute(url: string): Promise<string> {
  const handler = createStaticHandler(routes)
  const context = await handler.query(new Request(new URL(url, 'http://localhost')))
  if (context instanceof Response) throw new Error(`${url} answered with ${context.status}`)
  const router = createStaticRouter(handler.dataRoutes, context)
  return renderToString(createElement(StaticRouterProvider, { router, context, hydrate: false })).replaceAll('<!-- -->', '')
}

function scan(where: string, text: string): string[] {
  const hits: string[] = []
  for (const m of text.matchAll(OWNER_WORD)) hits.push(`${where}: owner word "${m[0]}"`)
  for (const m of text.matchAll(TASK_ID)) hits.push(`${where}: task/decision id "${m[0]}"`)
  for (const m of text.matchAll(PINNED_BUILD)) hits.push(`${where}: pinned build word "${m[0]}"`)
  return hits
}

describe('WAIT copy guard across every route of e2e/routes.ts (W2b-T129)', () => {
  test('renders every route of e2e/routes.ts with no "owner", task/decision id, or pinned-build wording', async () => {
    expect(ALL_ROUTES.length).toBeGreaterThanOrEqual(30)
    const found: string[] = []
    for (const route of ALL_ROUTES) {
      const html = await renderRoute(route)
      found.push(...scan(route, visibleText(html)))
    }
    expect(found).toEqual([])
  })

  test('KeysWaiting, Request path WorldCard and UNBUILT hold no "owner", task id, level id, or "pinned" build word', () => {
    const levelIds = GAMES.games.flatMap((game) => game.levels.map((level) => level.id)).filter((id) => id.includes('-'))
    const parts = [
      { where: 'KeysWaiting', text: visibleText(renderToStaticMarkup(createElement(KeysWaiting))) },
      { where: 'FloorCard', text: visibleText(renderToStaticMarkup(createElement(FloorCard))) },
      { where: 'UNBUILT.traceRoom', text: [UNBUILT.traceRoom.title, UNBUILT.traceRoom.lead, UNBUILT.traceRoom.heading, ...UNBUILT.traceRoom.holds].join(' ') },
    ]
    const found: string[] = []
    for (const part of parts) {
      found.push(...scan(part.where, part.text))
      for (const id of levelIds) {
        if (new RegExp(`\\b${id}\\b`).test(part.text)) found.push(`${part.where}: level id "${id}"`)
      }
    }
    expect(found).toEqual([])
    expect(parts[0].text).not.toContain('scripts/')
    expect(parts[0].text).toContain('Reference dispatch tables not recorded yet')
  })
})
