/*
 * DC-B for Trace attribution (`gap-hunt`): in view at the twelve sizes of the defect class, on a test build (e2e/support/hunt.ts).
 *
 * At 1440 x 900, 1366 x 768, 1280 x 620, 1024 x 768, 412 x 915, 390 x 844, 375 x 812, 360 x 800, 360 x 640, 320 x 640, 844 x 390 and 640 x 400,
 * each of the four levels is played by the keys alone from its first run to its result (e2e/support/walks.ts' walkers: `gap` and `attribute`
 * in the list, `read` in the dock, `graphs` by its count). After every key the focused control is wholly in the viewport and is what is drawn at
 * its centre; at the start the first run's Next is, and on `read` the ringed first move; every control of the dock and of the drawing is a
 * touch target of at least 44 px where the screen is a phone's; the goal's number and its end are on the screen without opening "more";
 * and the page never scrolls sideways.
 *
 *   npx playwright test e2e/gap-hunt-sizes.spec.ts --workers=2
 */
import type { Page } from '@playwright/test'
import type { HuntLevelId } from '../packages/play/gap-hunt/types'
import { walkOf } from './support/front'
import { expect, huntGame, openHunt, test, useTestBuild, wholeAndTop } from './support/hunt'
import { huntWalkWith } from './support/walks'

useTestBuild()

const SIZES: readonly (readonly [number, number])[] = [
  [1440, 900],
  [1366, 768],
  [1280, 620],
  [1024, 768],
  [412, 915],
  [390, 844],
  [375, 812],
  [360, 800],
  [360, 640],
  [320, 640],
  [844, 390],
  [640, 400],
]

const LEVELS: readonly HuntLevelId[] = ['read', 'graphs', 'gap', 'attribute']

/** Records, a moment after every key, whether the focused control is wholly in view and on top at its centre. */
async function watchFocus(page: Page): Promise<void> {
  await page.evaluate(() => {
    const seen: string[] = []
    ;(window as unknown as { __dcb: string[] }).__dcb = seen
    document.addEventListener(
      'keydown',
      (event) => {
        const key = event.code
        window.setTimeout(
          () =>
            requestAnimationFrame(() => {
              const active = document.activeElement
              if (active === null || active === document.body || active.tagName === 'MAIN') return
              const r = active.getBoundingClientRect()
              // A box larger than the screen (a table's scroll region) cannot be whole in it: it must cover the screen's middle instead.
              const oversized = r.height > window.innerHeight || r.width > window.innerWidth
              const whole = oversized ? r.top < window.innerHeight / 2 && r.bottom > window.innerHeight / 2 : r.width > 0 && r.height > 0 && r.left >= -0.5 && r.top >= -0.5 && r.right <= window.innerWidth + 0.5 && r.bottom <= window.innerHeight + 0.5
              const cx = (Math.max(r.left, 0) + Math.min(r.right, window.innerWidth)) / 2
              const cy = (Math.max(r.top, 0) + Math.min(r.bottom, window.innerHeight)) / 2
              const hit = document.elementFromPoint(cx, cy)
              const owner = active.closest('label') ?? active
              const top = hit !== null && (owner.contains(hit) || hit.contains(active))
              if (!whole || !top) {
                const name = (active.getAttribute('aria-label') ?? (active as HTMLInputElement).labels?.[0]?.textContent ?? active.textContent ?? active.tagName).trim().replace(/\s+/g, ' ').slice(0, 60)
                seen.push(`${key}: "${name}" ${whole ? '' : 'is not wholly in view'}${!whole && !top ? ' and ' : ''}${top ? '' : `is under ${hit?.tagName.toLowerCase()}.${hit?.className}`} at ${[r.left, r.top, r.width, r.height].map(Math.round).join(',')}${(() => { const box = active.closest('.es-frame__view, [data-dock-main]'); if (box === null) return ''; const b = box.getBoundingClientRect(); return ` in a box at ${Math.round(b.top)} to ${Math.round(b.bottom)}, scrolled ${Math.round(box.scrollTop)} of ${box.scrollHeight - box.clientHeight}` })()}`)
              }
            }),
          120,
        )
      },
      true,
    )
  })
}

/** The controls of the dock and the drawing that are smaller than 44 px either way, on a phone's screen. */
async function smallTargets(page: Page): Promise<string[]> {
  return huntGame(page).evaluate((game) => {
    const out: string[] = []
    const targets = game.querySelectorAll('[data-dock] :is(button, select, input:not([type="radio"]), label:has(input[type="radio"])), [data-frame-diagram] :is(button, select, input:not([type="radio"]), label:has(input[type="radio"]))')
    for (const target of targets) {
      const r = target.getBoundingClientRect()
      if (r.width === 0 || r.height === 0 || getComputedStyle(target).visibility === 'hidden' || target.closest('[inert]') !== null) continue
      if (r.width < 43.5 || r.height < 43.5) out.push(`${(target.textContent ?? target.tagName).trim().replace(/\s+/g, ' ').slice(0, 40)}: ${Math.round(r.width)} x ${Math.round(r.height)}`)
    }
    return out
  })
}

for (const [width, height] of SIZES) {
  test.describe(`at ${width} x ${height}`, () => {
    test.use({ viewport: { width, height } })

    for (const level of LEVELS) {
      test(`${level}: the keys play it to its result with focus whole and on top after every key, controls of 44 px on a phone, the goal's number in view`, async ({ page }) => {
        test.setTimeout(240_000)
        await openHunt(page, level, { met: false })
        const game = huntGame(page)
        await watchFocus(page)
        // The start: the first run's Next, and the goal's number and its end, whole on the screen with "more" closed.
        const next = game.locator('[data-intro-next]')
        await next.waitFor()
        // The page is still at its top: the goal's number to beat and its end are read there first.
        const goal = await game.locator('.es-goal [data-part="target"], .es-goal [data-part="ends"]').evaluateAll((parts) =>
          parts.map((part) => {
            const box = part.closest('.es-frame__goal-box')?.getBoundingClientRect()
            const first = part.getClientRects()[0]
            return first !== undefined && box !== undefined && first.top >= Math.max(0, box.top) - 0.5 && first.bottom <= Math.min(window.innerHeight, box.bottom) + 0.5
          }),
        )
        if (level === 'gap' || level === 'attribute') expect(goal, "the goal's number to beat and its end, with more closed").toEqual([true, true])
        const narrow = width < 1024
        if (narrow) expect(await smallTargets(page), 'touch targets under 44 px at the start').toEqual([])
        // On a short screen the goal, the drawing and the dock cannot share one 390 px height: a learner scrolls to the control in hand, as
        // engine-floor's own sizes spec allows under 700 px. The assertion is unchanged after the scroll.
        if (height < 700) {
          await next.evaluate((element) => element.scrollIntoView({ block: 'center' }))
          await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(null)))))
        }
        expect(await wholeAndTop(next), "the first run's Next").toMatchObject({ whole: true, top: true })

        const walk = walkOf(page)
        await huntWalkWith(level)(page, walk)
        await page.waitForTimeout(300)
        const misses = await page.evaluate(() => (window as unknown as { __dcb: string[] }).__dcb)
        expect(misses, 'a focused control that is not wholly in view or not on top').toEqual([])
        expect(walk.problems(), 'a focus stop that a keyboard user cannot see').toEqual([])
        if (narrow) expect(await smallTargets(page), 'touch targets under 44 px at the result').toEqual([])
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 'the page scrolls sideways by').toBeLessThanOrEqual(0)
      })
    }

    test('read: the ringed first move is whole and on top', async ({ page }) => {
      await openHunt(page, 'read', { met: false })
      const game = huntGame(page)
      await game.locator('.es-intro').first().waitFor()
      for (let guard = 0; guard < 8 && (await game.locator('.es-intro[data-intro="parts"]').count()) > 0; guard++) await game.locator('[data-intro-next]').click()
      await expect(game.locator('.es-intro[data-intro="move"]')).toBeVisible()
      const ring = game.locator('[data-dock] .es-marker[data-kind="ring"] label')
      // The same short-screen allowance: the control in hand is scrolled to, then measured whole and on top.
      if (height < 700) {
        await ring.evaluate((element) => element.scrollIntoView({ block: 'center' }))
        await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(null)))))
      }
      expect(await wholeAndTop(ring), 'the ringed launch call').toMatchObject({ whole: true, top: true })
    })
  })
}
