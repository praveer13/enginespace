/*
 * W1-T04: the item block as markup (the server renderer; the browser walk is e2e/items.spec.ts): the ticket that waits, the ticket
 * for a family that no task has built, and the first ticket of an attempt, which holds a seed and no key. And the event the
 * block writes: it passes the ledger's strict codec, carries no key, and grades again to what it recorded.
 */
import { describe, expect, test } from 'bun:test'
import { createElement as h, type ReactElement } from 'react'
import { renderToString } from 'react-dom/server'
import { StaticRouter } from 'react-router'
import { decodeEvent, stampEvent } from '@es/ledger'
import type { WriterContext } from '@es/ledger'
import { answerItem, FAMILIES, plain, regradeItem, resultOf, startAttempt } from '@es/play/items'
import type { Gen } from '@es/play/items'
import { bubbleWidth } from '@es/play/items/families/tr2/bubble-width'
import Attempt from '@/items/Attempt'
import { seedLabel } from '@/items/answer'
import { itemDraft } from '@/items/event'
import { ItemBlock } from '@/items/ItemBlock'
import { keyOf, toy, wrongOf } from '../play/items-support.ts'

const render = (element: ReactElement) => renderToString(h(StaticRouter, { location: '/m/tr2/l0-sample' }, element)).replaceAll('<!-- -->', '')
const block = (family: string, level: number, count = 3) => ({ type: 'item' as const, family, level, count })

describe('the ticket that waits', () => {
  const html = render(h(ItemBlock, { block: block('tr2.bubble-width', 2), scope: 'tr2.l0' }))

  test('says what is coming, how many, and at what level, and draws no seed: entropy is read when the stub is pulled', () => {
    expect(html).toContain('data-block="item"')
    expect(html).toContain('data-phase="idle"')
    expect(html).toContain('The numbers are drawn when you start. Answer, say how sure you are, and read why. Nothing is timed.')
    expect(html).toContain('<span class="es-sheet-line__qty">3x</span>')
    expect(html).toContain('Bubble width')
    expect(html).toContain('on your own')
    expect(html).not.toContain('data-seed')
    expect(html).not.toContain('Seed ')
  })

  test('shows no id, and has a button that is not held down: an item is called a question everywhere', () => {
    for (const id of ['tr2.bubble', 'tr2.async-overlap', 'tr2.l0', 'tr2.bubble-width']) expect(html.replace(/data-(?:scope|family)="[^"]*"/g, '')).not.toContain(id)
    expect(html).toMatch(/<button type="button" class="es-primary-button__pull"(?![^>]*disabled)[^>]*>/)
    expect(html).toContain('Start questions')
    expect(html.replace(/<[^>]*>/g, ' ')).not.toMatch(/\bitems?\b/i)
  })

  test('is a sheet like the other blocks, titled Questions', () => {
    expect(html).toContain('<h2 class="es-sheet__title">Questions</h2>')
    expect(html).toContain('class="es-sheet es-c-block"')
  })

  test('counts one question as 1x, and says neither the count nor the pass rule in its own sentence', () => {
    const one = render(h(ItemBlock, { block: block('tr2.bubble-width', 2, 1), scope: 'tr2.l0' }))
    expect(one).toContain('<span class="es-sheet-line__qty">1x</span>')
    expect(one).not.toContain('1 question')
    expect(one).not.toContain('passed when')
  })
})

describe('the ticket for a family that is not built, or a level it does not offer', () => {
  test('says the questions are not published yet, holds the button down, and starts nothing', () => {
    const html = render(h(ItemBlock, { block: block('tr2.no-such-family', 2), scope: 'tr2.l3' }))
    expect(html).toContain('data-phase="unbuilt"')
    expect(html).toContain('These questions are not published yet.')
    expect(html).not.toContain('Not built yet')
    expect(html).not.toContain('tr2.no-such-family</')
    expect(html).toMatch(/<button type="button" class="es-primary-button__pull"[^>]*disabled=""/)
  })

  test('a level the family offers no variant at says which levels it does', () => {
    const upper: Gen = toy({ id: 'tr2.upper', variants: [{ id: 'one', title: 'One', kcs: ['tr2.bubble'], levels: [2, 3] }], make: (seed, level, variant) => bubbleWidth.make(seed, level, 'close-it') && { variant, level, seed, kcs: ['tr2.bubble'], stem: [], givens: [], worked: [], answer: { kind: 'numeric', label: 'n', unit: 'tokens', truth: 1, tolerance: {} }, params: {} } })
    const html = render(h(ItemBlock, { block: block('tr2.upper', 0), scope: 'tr2.l3', families: [upper] }))
    expect(html).toContain('There are no worked example questions on this topic yet.')
    expect(html).toContain('disabled=""')
  })
})

describe('the first ticket of an attempt', () => {
  const entropy = [11, 222, 3333]
  const html = render(h(Attempt, { gen: bubbleWidth, level: 2, entropy, scope: 'tr2.l0', onRestart: () => undefined }))
  const attempt = startAttempt(bubbleWidth, 2, entropy)
  const first = attempt.served[0]

  test('holds the seed it was drawn from, in the foot line and as data, and the question with its numbers', () => {
    expect(html).toContain('data-phase="asking"')
    expect(html).toContain(`data-seed="${first.seed}"`)
    expect(html).toContain(`Seed ${seedLabel(first.seed)}`)
    expect(html).toContain('new numbers')
    expect(html).toContain('Question 1 of 3')
    expect(html).toContain(plain(first.item.stem).replace(/'/g, '&#x27;'))
    for (const given of first.item.givens) expect(html).toContain(given.label)
  })

  test('takes the answer in a field or as radios, and three buttons for how sure', () => {
    if (first.item.answer.kind === 'numeric') {
      expect(html).toContain('class="es-field__input"')
      expect(html).toContain('inputMode="decimal"')
    } else {
      expect(html).toContain('type="radio"')
    }
    expect(html.match(/aria-pressed="false"/g)).toHaveLength(3)
    for (const tap of ['guess', 'think so', 'sure']) expect(html).toContain(`>${tap}<`)
    expect(html).toContain('Check answer')
    expect(html).toContain('How sure are you?')
    expect(html).toMatch(/aria-labelledby="[^"]+"/)
  })

  test('is marked as the sheet the next decision acts on while it waits for an answer', () => {
    expect(html).toContain('data-lamp="true"')
  })

  test('holds no key and no solution: neither the sentences that explain nor a mark of a verdict are in the markup', () => {
    for (const attemptEntropy of [[5, 6, 7], [100, 200, 300], [1, 2, 4]]) {
      const page = render(h(Attempt, { gen: bubbleWidth, level: 2, entropy: attemptEntropy, scope: 'tr2.l0', onRestart: () => undefined }))
      const first = startAttempt(bubbleWidth, 2, attemptEntropy).served[0].item
      for (const step of bubbleWidth.solution(first)) {
        const sentence = plain(step.text.filter((part) => part.t === 'text'))
        for (const piece of sentence.split(/(?<=\.)\s/).filter((text) => text.length > 30)) expect(page).not.toContain(piece.replace(/'/g, '&#x27;'))
      }
      if (first.answer.kind === 'choice') for (const option of first.answer.options) expect(page).not.toContain(plain(option.why).replace(/'/g, '&#x27;'))
      expect(page).not.toContain('data-ok')
      expect(page).not.toContain('es-item__reveal')
      expect(page).not.toContain('"truth"')
    }
  })

  test('puts the question first, then the numbers, then the slip, so the page reads as a ticket is filled', () => {
    const at = (text: string) => html.indexOf(text)
    expect(at('Question 1 of 3')).toBeLessThan(at(plain(first.item.stem).replace(/'/g, '&#x27;')))
    expect(at('es-item__givens')).toBeLessThan(at('How sure are you?'))
    expect(at('How sure are you?')).toBeLessThan(at('Seed '))
    expect(at('Seed ')).toBeLessThan(at('Check answer'))
  })
})

describe('the event the block writes', () => {
  const context: WriterContext = { clock: { nowIso: () => '2026-11-04T09:30:00.000Z', tzOffsetMinutes: () => 0 }, newId: () => 'ev-1', dev: 'dev-a1' }

  test('is an item event that the ledger\'s strict codec takes, for a right answer and for a wrong one, for each shape', () => {
    for (const level of [0, 2, 3] as const) {
      let attempt = startAttempt(bubbleWidth, level, [3, 77, 1234])
      for (const [index, served] of attempt.served.entries()) {
        attempt = answerItem(bubbleWidth, attempt, index, index === 1 ? wrongOf(served.item) : keyOf(served.item), index === 0 ? 'sure' : undefined)
        const draft = itemDraft(resultOf(attempt, index))
        const event = stampEvent(context, draft)
        expect(event.kind).toBe('item')
        expect(decodeEvent(JSON.parse(JSON.stringify(event))).ok).toBe(true)
        expect(event.ref).toBe(`item:gen/tr2.bubble-width/${served.item.variant}`)
        expect(event).toMatchObject({ ok: index !== 1, provenance: 'unseen', seed: served.seed, rev: served.item.rev })
      }
    }
  })

  test('carries the confidence only when one was tapped, and the learner\'s answer with its level, and no key, no solution and no time', () => {
    let attempt = startAttempt(bubbleWidth, 2, [9, 10, 11])
    attempt = answerItem(bubbleWidth, attempt, 0, keyOf(attempt.served[0].item), 'think')
    attempt = answerItem(bubbleWidth, attempt, 1, keyOf(attempt.served[1].item))
    const tapped = itemDraft(resultOf(attempt, 0))
    const silent = itemDraft(resultOf(attempt, 1))
    expect(tapped.conf).toBe('think')
    expect('conf' in silent).toBe(false)
    expect(tapped.data).toEqual({ answer: { level: 2, response: keyOf(attempt.served[0].item) } })
    const text = JSON.stringify(tapped)
    for (const forbidden of ['truth', 'solution', 'why', 'ms', 'duration']) expect(text).not.toContain(`"${forbidden}"`)
  })

  test('carries data.lesson when given a lesson id, and omits it for non-lesson scopes', () => {
    let attempt = startAttempt(bubbleWidth, 2, [9, 10, 11])
    attempt = answerItem(bubbleWidth, attempt, 0, keyOf(attempt.served[0].item))
    const inLesson = stampEvent(context, itemDraft(resultOf(attempt, 0), 'tr0.l1'))
    expect(decodeEvent(JSON.parse(JSON.stringify(inLesson))).ok).toBe(true)
    expect(inLesson.kind === 'item' ? inLesson.data.lesson : undefined).toBe('tr0.l1')
    const outside = stampEvent(context, itemDraft(resultOf(attempt, 0), 'today'))
    expect(decodeEvent(JSON.parse(JSON.stringify(outside))).ok).toBe(true)
    expect(outside.kind === 'item' ? 'lesson' in outside.data : true).toBe(false)
  })

  test('grades again, from the seed and the answer alone, to what it recorded, and an edit of the score changes nothing', () => {
    for (const family of FAMILIES) {
      let attempt = startAttempt(family, 2, [1, 20, 300])
      for (const [index, served] of attempt.served.entries()) {
        attempt = answerItem(family, attempt, index, index === 2 ? wrongOf(served.item) : keyOf(served.item))
        const event = stampEvent(context, itemDraft(resultOf(attempt, index)))
        if (event.kind !== 'item') throw new Error('an item event')
        const again = regradeItem({ ref: event.ref, seed: event.seed, rev: event.rev, answer: event.data.answer })
        expect(again).toMatchObject({ valid: true, ok: event.ok, score: event.score, stale: false })
        // The edited event: the grade is not read from it.
        const edited = regradeItem({ ref: event.ref, seed: event.seed, rev: event.rev, answer: event.data.answer })
        expect(edited).toMatchObject({ ok: index !== 2 })
      }
    }
  })
})
