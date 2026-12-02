/*
 * W2b-T102: the Trace Room route (/trace-room and /trace-room/:trace) in production.
 * Lists the synthetic traces made by the course's step-loop model, shows an unknown trace id cleanly with no viewer,
 * and opens a specimen id lazily (rendering the Suspense fallback in SSR).
 */
import { describe, expect, test } from 'bun:test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Route, Routes, StaticRouter } from 'react-router'
import { Component as TraceRoom } from '@/pages/TraceRoom'

const at = (location: string) =>
  renderToStaticMarkup(h(StaticRouter, { location }, h(Routes, null, h(Route, { path: '/trace-room/:trace', element: h(TraceRoom) }), h(Route, { path: '/trace-room', element: h(TraceRoom) }))))

describe('the Trace Room route in production (W2b-T102)', () => {
  test('lists synthetic traces with one heading and plain waiting copy on /trace-room', () => {
    const markup = at('/trace-room')
    expect(markup.match(/<h1/g)?.length).toBe(1)
    expect(markup).toContain('Synthetic traces')
    expect(markup).toContain('/trace-room/synthetic-7')
    expect(markup).toContain('not recorded yet')
    expect(markup).not.toContain('W2-T20')
    expect(markup).not.toContain('Trace id')
    expect(markup).not.toMatch(/\b(pinned|measured|owner)\b/i)
  })

  test('shows an unknown trace id with one heading and no viewer', () => {
    const markup = at('/trace-room/sample')
    expect(markup.match(/<h1/g)?.length).toBe(1)
    expect(markup).toContain('Trace id: sample')
    expect(markup).not.toContain('data-trace-view')
    expect(markup).not.toContain('W2-T20')
  })

  test('opens a synthetic specimen id lazily with one heading', () => {
    const markup = at('/trace-room/synthetic-7')
    expect(markup.match(/<h1/g)?.length).toBe(1)
    expect(markup).toContain('All traces')
    expect(markup).not.toContain('Not published yet')
  })
})
