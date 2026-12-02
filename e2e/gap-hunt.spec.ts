/*
 * W2-T20's acceptance checks for Trace attribution (`gap-hunt`) in the instrument frame, in Playwright's Chromium, on a test build of the
 * site (e2e/support/hunt.ts):
 *
 *   1. Every level plays to its result by pointer, at a desk and on a phone: `gap` and `attribute` in the list, `read` in the dock's two radio
 *      groups, `graphs` by its count with the replay drawn at node level. The keyboard plays them too (e2e/walks.spec.ts).
 *   2. DC-A, nothing moves: the drawing, the readout, the switch and Submit keep their boxes across the guess's commit, a pick, a mark on the
 *      lanes and a take-back; Commit pressed twice at its spot presses nothing that came up there.
 *   3. DC-C, keys: Enter twice on Commit commits once and leaves focus on a heading; `M`, `X` and the digits held down act once.
 *   4. DC-D, one seed: a graded run and a Prove run put their seed in no attribute, text or address, and offer neither Restart level nor New
 *      numbers in a Prove run; a Prove run that passes is read as proved, in the foot and on the Progress page; Prove mode starts only from its
 *      own control.
 *   5. DC-F, no self-scroll: the page's scroll stays put for 5 s with no input at 360 x 800 and 390 x 844, the first run's chunk held 800 ms and
 *      the processor throttled 4 times.
 *   6. DC-G, reduced motion: after a zoom, a pan, a mark and the result nothing runs, and the zoom cuts.
 *   7. The viewer's bounds hold in the frame: at most 5,000 rectangles a frame, and a frame's draw at most 8 ms at the 95th percentile.
 *   8. A lesson's graded `attribute` block runs graded, on a seed drawn when it starts, and a step of it is finished in the list at 360 px
 *      (the tracker's fourth check), and the lesson offers no way into Prove mode.
 *   9. What the learner reads: the synthetic label on the trace, no build word, task id or level id, and axe clean.
 *
 *   npx playwright test e2e/gap-hunt.spec.ts --workers=2
 */
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { huntLevel } from '../packages/play/gap-hunt/session'
import { HUNT_CATEGORY_ORDER } from '../packages/play/gap-hunt/types'
import type { TraceProbe } from '../src/trace/test-hook'
import { bannedOn } from './support/copy-scan'
import { withKeptBlocks, KEPT_LESSON } from './support/kept-blocks'
import { boxesOf, builtDist, caseInList, expect, guessByPointer, huntGame, listOn, openHunt, ORIGIN, running, seedNow, seedOfPage, test, useTestBuild } from './support/hunt'
import { huntPlan } from './support/walks'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

useTestBuild()

const verdict = (page: Page) => huntGame(page).locator('[data-result] [data-result-heading]')
const probe = <T,>(page: Page, read: (p: TraceProbe) => T): Promise<T> => page.evaluate(`(${read.toString()})(window.__esTrace)`) as Promise<T>

/** The kernel case of `read` by pointer: the launch call, then its kernel, then Submit. */
async function readByPointer(page: Page, seed: number): Promise<void> {
  const target = huntPlan('read', seed, 0).read
  if (target === null) throw new Error('no launch and kernel')
  await huntGame(page).locator(`[data-hunt-calls] [data-span="${target.launch}"]`).click()
  await huntGame(page).locator(`[data-hunt-kernels] [data-span="${target.kernel}"]`).click()
  await huntGame(page).locator('[data-hunt-submit]').click()
}

test.describe('every level plays to its result by pointer', () => {
  for (const viewport of [
    { width: 1280, height: 800 },
    { width: 390, height: 844 },
  ]) {
    test(`at ${viewport.width} x ${viewport.height}: read, graphs, gap and attribute`, async ({ page }) => {
      test.setTimeout(240_000)
      await page.setViewportSize(viewport)
      await openHunt(page, 'read')
      await readByPointer(page, await seedOfPage(page))
      await expect(verdict(page)).toHaveText('Finished (practice)')
      await expect(huntGame(page).locator('[data-result]')).toContainText('correlation id')

      await openHunt(page, 'graphs')
      await huntGame(page).locator('[data-replay="node"]').click()
      await expect(huntGame(page).locator('[data-replay="node"]')).toHaveAttribute('aria-pressed', 'true')
      await huntGame(page).getByLabel('Your count, in kernels').fill(String(huntPlan('graphs', 0, 0).kernels))
      await huntGame(page).locator('[data-hunt-commit]').click()
      await expect(verdict(page)).toHaveText('Finished (practice)')

      for (const level of ['gap', 'attribute'] as const) {
        await openHunt(page, level)
        await caseInList(page, level, 0, 0)
        await expect(verdict(page)).toHaveText('Finished (practice)')
        await expect(huntGame(page).locator('[data-hunt-debrief]')).toContainText('1 of 1 step passed.')
        await expect(huntGame(page).locator('[data-hunt-overlay]')).toHaveCount(1)
      }
    })
  }
})

test.describe('DC-A: nothing moves under the hand', () => {
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
  ]) {
    test(`at ${viewport.width} x ${viewport.height}: the drawing, the readout and Submit keep their boxes across a commit, a pick, a mark on the lanes and a take-back`, async ({ page }) => {
      test.setTimeout(180_000)
      await page.setViewportSize(viewport)
      await openHunt(page, 'attribute')
      await page.locator('[data-hunt-diagram]').waitFor()
      const plan = huntPlan('attribute', 0, 0)
      const stage = { view: '.es-frame__view', readout: '.es-frame__readout', legend: '.es-frame__legend', dock: '[data-dock]' }
      const before = await boxesOf(page, stage)
      await guessByPointer(page, plan.guess)
      expect(await boxesOf(page, stage), 'after the commit').toEqual(before)
      await listOn(page)
      const held = { ...stage, submit: '[data-hunt-submit]', why: '[data-hunt-missing]', modes: '[data-trace-modes]', tally: '[data-list-tally]', row: `[data-trace-list] [data-stretch="${plan.marked[0]}"]` }
      // The row in hand is brought into view first, as a learner scrolls to it: what is measured is what the pick itself moves.
      await page.locator(`[data-trace-list] [data-stretch="${plan.marked[0]}"]`).scrollIntoViewIfNeeded()
      const ready = await boxesOf(page, held)
      await page.locator(`[data-trace-list] [data-stretch="${plan.marked[0]}"] [data-cat="${plan.rows[plan.marked[0]].category}"]`).click()
      expect(await boxesOf(page, held), 'after the first pick').toEqual(ready)
      await page.locator(`[data-trace-list] [data-stretch="${plan.marked[0]}"] [data-cat="both-idle"]`).click()
      expect(await boxesOf(page, held), 'after a second pick').toEqual(ready)
      // The take-back of the learner's own mark: the list of marks shrinks under Submit, and nothing over it moves.
      const take = page.locator('[data-own-mark] button').last()
      await take.scrollIntoViewIfNeeded()
      const lines = { submit: '[data-hunt-submit]', why: '[data-hunt-missing]', readout: '.es-frame__readout', view: '.es-frame__view' }
      const lined = await boxesOf(page, lines)
      await take.click()
      expect(await boxesOf(page, lines), 'after a take-back').toEqual(lined)
      // On the lanes: a mark made with the keys moves nothing either.
      await page.locator('[data-trace-mode="lanes"]').click()
      await page.locator('[data-trace-view]').waitFor()
      const lanes = { view: '.es-frame__view', readout: '.es-frame__readout', submit: '[data-hunt-submit]', bar: '[data-trace-bar]' }
      await page.locator('[data-trace-view]').focus()
      const open = await boxesOf(page, lanes)
      for (const key of ['KeyK', 'KeyM', 'KeyK', 'KeyM', 'Digit1']) await page.keyboard.press(key)
      expect(await boxesOf(page, lanes), 'after a mark on the lanes').toEqual(open)
    })
  }

  test('Commit pressed twice at its spot commits once, and the second press lands on nothing that acts', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await openHunt(page, 'attribute')
    await page.locator('[data-hunt-predict] [data-cat="kernel"]').click()
    const box = await page.locator('[data-hunt-commit]').boundingBox()
    if (box === null) throw new Error('no Commit')
    const x = box.x + box.width / 2
    const y = box.y + box.height / 2
    await page.mouse.click(x, y)
    await page.waitForTimeout(250)
    const marksBefore = await page.locator('[data-readout-id="marks"] dd').innerText()
    await page.mouse.click(x, y)
    await expect(page.locator('[data-hunt-predict]')).toHaveCount(0)
    expect(await page.locator('[data-readout-id="marks"] dd').innerText()).toBe(marksBefore)
    await expect(page.locator('[data-hunt-notice]')).toHaveText('')
  })
})

test.describe('DC-C: a key pressed twice or held acts once', () => {
  test('Enter twice on Commit commits once and leaves focus on the heading of the marks', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await openHunt(page, 'gap')
    await page.locator('[data-hunt-predict] [data-cat="kernel"]').click()
    await page.locator('[data-hunt-commit]').focus()
    await page.keyboard.press('Enter')
    await page.keyboard.press('Enter')
    await expect(page.locator('[data-hunt-predict]')).toHaveCount(0)
    await expect.poll(() => page.evaluate(() => document.activeElement?.hasAttribute('data-hunt-head') ?? false)).toBe(true)
    await expect(page.locator('[data-hunt-notice]')).toHaveText('')
  })

  test('on the lanes `M`, `X` and the digits held down act once; in the list a digit held down picks once', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await openHunt(page, 'attribute')
    await guessByPointer(page, 0)
    const viewer = page.locator('[data-trace-view]')
    await viewer.focus()
    const repeat = (code: string, key: string) =>
      viewer.evaluate((element, [c, k]) => element.dispatchEvent(new KeyboardEvent('keydown', { code: c, key: k, repeat: true, bubbles: true, cancelable: true })), [code, key] as const)
    await page.keyboard.press('KeyK')
    await page.keyboard.press('KeyM')
    await expect(page.locator('[data-command="mark"]')).toHaveText('Finish mark')
    // A held M does not finish the mark it started.
    for (let i = 0; i < 5; i++) await repeat('KeyM', 'm')
    await expect(page.locator('[data-command="mark"]')).toHaveText('Finish mark')
    await page.keyboard.press('Escape')
    // A held X names the cause once, and does not take it back: the cursor on the first span of the main thread, then X and its repeats.
    await page.locator('[data-trace-mirror] [data-row-button]').first().focus()
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('ArrowUp')
    const causeLine = page.locator('[data-hunt-cause] dd')
    await expect(causeLine).toHaveText('none named yet')
    await page.keyboard.press('KeyX')
    await expect(causeLine.locator('code')).toHaveCount(1)
    const once = await causeLine.innerText()
    for (let i = 0; i < 5; i++) await repeat('KeyX', 'x')
    expect(await causeLine.innerText()).toBe(once)
    // A held digit tags nothing more.
    const marks = await page.locator('[data-readout-id="marks"] dd').innerText()
    for (let i = 0; i < 5; i++) await repeat('Digit3', '3')
    expect(await page.locator('[data-readout-id="marks"] dd').innerText()).toBe(marks)
    // In the list, a digit held down on a row picks once.
    await listOn(page)
    const row = page.locator('[data-trace-list] input[data-row="0"]').first()
    await row.focus()
    await page.keyboard.press('Digit2')
    await expect(page.locator('[data-trace-list] [data-stretch="0"]')).toHaveAttribute('data-category', 'copy')
    const prevented = await page.locator('[data-trace-list] input[data-row="0"][value="copy"]').evaluate((element) => {
      const event = new KeyboardEvent('keydown', { code: 'Digit4', key: '4', repeat: true, bubbles: true, cancelable: true })
      element.dispatchEvent(event)
      return event.defaultPrevented
    })
    expect(prevented).toBe(true)
    await expect(page.locator('[data-trace-list] [data-stretch="0"]')).toHaveAttribute('data-category', 'copy')
  })
})

test.describe('DC-D: one seed, and a Prove run read as proved', () => {
  test('a graded run puts its seed in no attribute, text or address, and its steps are three new ones', async ({ page }) => {
    test.setTimeout(120_000)
    await page.setViewportSize({ width: 1280, height: 800 })
    await openHunt(page, 'attribute')
    await page.getByRole('button', { name: 'Start a graded run' }).click()
    await expect(huntGame(page)).toHaveAttribute('data-mode', 'graded')
    const seed = await seedNow(page)
    expect(seed).not.toBe(0)
    await expect(page.locator('[data-seed]')).toHaveCount(0)
    const seen = await page.evaluate((s) => {
      const text = String(s)
      const inAttribute = [...document.querySelectorAll('*')].some((element) => [...element.attributes].some((a) => a.value.split(/\D+/).includes(text)))
      return { inAttribute, inText: document.body.innerText.split(/\D+/).includes(text), inUrl: window.location.href.includes(text) }
    }, seed)
    expect(seen).toEqual({ inAttribute: false, inText: false, inUrl: false })
    await expect(huntGame(page).locator('[data-hunt-case]')).toHaveText('The step to attribute: 1 of 3')
  })

  test('Prove mode starts only from its own control: the Prove level offers it, other levels and a graded run do not', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await openHunt(page, 'gap')
    await expect(page.locator('[data-prove-entry]')).toHaveCount(0)
    await openHunt(page, 'attribute')
    await expect(page.locator('[data-prove-entry]')).toHaveAttribute('href', '/play/gap-hunt?level=attribute&mode=prove')
    await page.getByRole('button', { name: 'Start a graded run' }).click()
    await expect(page.locator('[data-prove-panel]')).toHaveCount(0)
  })

  test('a Prove run of `attribute` passes and is read as proved, with no Restart level or New numbers while it runs, and no seed on the page', async ({ page }) => {
    test.setTimeout(240_000)
    await page.setViewportSize({ width: 390, height: 844 })
    await openHunt(page, 'attribute', { mode: 'prove' })
    await expect(page.locator('[data-prove-panel]')).toBeVisible()
    await expect(page.locator('[data-prove-panel]')).not.toHaveAttribute('data-stake', 'reading')
    await page.getByLabel('My coding agent and any AI chat are closed.').check()
    await page.getByRole('button', { name: 'Start the Prove run' }).click()
    await huntGame(page).locator('[data-hunt-controls]').waitFor()
    const seed = await seedNow(page)
    await expect(page.locator('[data-seed]')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Restart level' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'New numbers' })).toHaveCount(0)
    for (let at = 0; at < huntLevel('attribute', seed).cases.length; at++) await caseInList(page, 'attribute', seed, at)
    await expect(verdict(page)).toHaveText('Passed')
    const after = page.locator('[data-prove-after]')
    await expect(after).toHaveAttribute('data-prove-after', 'proved')
    await expect(page.locator('[data-prove-foot]')).toContainText('Proved, with your agent closed.')
    await expect(page.getByRole('button', { name: /^Next level/ })).toHaveCount(0)
    await page.goto(`${ORIGIN}/evidence`)
    await expect(page.locator('main')).toContainText(/Played .*, agent closed/)
  })
})

test.describe('DC-F: the page does not scroll itself', () => {
  for (const viewport of [
    { width: 360, height: 800 },
    { width: 390, height: 844 },
  ]) {
    for (const level of ['read', 'attribute'] as const) {
      test(`${level} at ${viewport.width} x ${viewport.height}: scrollY stays 0 for 5 s with no input, the first run's chunk held 800 ms and the processor 4 times slower`, async ({ page, context, served }) => {
        test.setTimeout(120_000)
        await page.setViewportSize(viewport)
        served.held.push({ path: /\/assets\/Intro-[^/]*\.js$/, ms: 800 })
        const cdp = await context.newCDPSession(page)
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
        await page.goto(`${ORIGIN}/play/gap-hunt?level=${level}`)
        const seen = await page.evaluate(
          () =>
            new Promise<number[]>((resolve) => {
              const ys: number[] = []
              const timer = window.setInterval(() => ys.push(window.scrollY), 100)
              window.setTimeout(() => {
                window.clearInterval(timer)
                resolve(ys)
              }, 5000)
            }),
        )
        expect(Math.max(...seen), `scrollY over 5 s: ${seen.filter((y) => y !== 0).slice(0, 5).join(', ')}`).toBe(0)
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
      })
    }
  }
})

test.describe('DC-G: reduced motion', () => {
  test('a zoom cuts, and after a zoom, a pan, a mark and the result nothing runs', async ({ page }) => {
    test.setTimeout(120_000)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize({ width: 1440, height: 900 })
    await openHunt(page, 'attribute')
    await guessByPointer(page, huntPlan('attribute', 0, 0).guess)
    await page.locator('[data-trace-view]').waitFor()
    await page.waitForFunction(() => (window.__esTrace?.draws() ?? 0) > 0)
    const widthOf = () => probe(page, (p) => p.window().toNs - p.window().fromNs)
    const wide = await widthOf()
    await page.locator('[data-trace-view]').focus()
    await page.keyboard.press('Equal')
    // The zoom cuts: the window is the new one at once, and the next frame draws it.
    expect(await widthOf()).toBeLessThan(wide)
    expect(await running(page), 'after a zoom').toEqual([])
    await page.keyboard.press('ArrowRight')
    expect(await running(page), 'after a pan').toEqual([])
    for (const key of ['KeyA', 'KeyK', 'KeyM', 'KeyK', 'KeyM', 'Digit1']) await page.keyboard.press(key)
    expect(await running(page), 'after a mark').toEqual([])
    await page.locator('[data-trace-mode="list"]').click()
    await openHunt(page, 'attribute')
    await caseInList(page, 'attribute', 0, 0)
    await expect(verdict(page)).toBeVisible()
    expect(await running(page), 'at the result').toEqual([])
  })
})

test.describe("the viewer's bounds in the frame", () => {
  test('a pan and a zoom across the step draw at most 5,000 rectangles a frame, each frame at most 8 ms at the 95th percentile', async ({ page }) => {
    test.setTimeout(120_000)
    await page.setViewportSize({ width: 1440, height: 900 })
    await openHunt(page, 'attribute')
    await guessByPointer(page, 0)
    await page.waitForFunction(() => (window.__esTrace?.draws() ?? 0) > 0)
    await probe(page, (p) => p.reset())
    const rects: number[] = []
    for (const command of [{ t: 'fit', what: 'all' }, { t: 'zoom', dir: 1 }, { t: 'pan', dir: 1 }, { t: 'pan', dir: -1 }, { t: 'zoom', dir: 1 }, { t: 'fit', what: 'step' }, { t: 'zoom', dir: -1 }] as const) {
      await page.evaluate((c) => window.__esTrace?.dispatch(c as never), command)
      await page.waitForTimeout(60)
      rects.push(await probe(page, (p) => p.rects()))
    }
    const costs = (await probe(page, (p) => p.costs())).sort((a, b) => a - b)
    expect(costs.length).toBeGreaterThan(3)
    const p95 = costs[Math.min(costs.length - 1, Math.floor(costs.length * 0.95))]
    console.log(`Trace attribution in the frame: ${costs.length} frames, draw p95 ${p95.toFixed(2)} ms, most rectangles ${Math.max(...rects)}`)
    expect(Math.max(...rects), 'rectangles in a frame (GAMES.md §6: at most 5,000)').toBeLessThan(5_000)
    expect(p95, "a frame's draw at the 95th percentile, ms (GAMES.md §6: 8 ms)").toBeLessThanOrEqual(8)
  })
})

test.describe("a lesson's graded block", () => {
  test('a lesson\'s `attribute` block runs graded on a seed of its own; a step is finished in the list at 360 px, the run to its result; no way into Prove mode', async ({ page, served }) => {
    test.setTimeout(300_000)
    await page.setViewportSize({ width: 360, height: 800 })
    const assets = path.join(builtDist(), 'assets')
    const file = readdirSync(assets).find((name) => KEPT_LESSON.chunk.test(name))
    if (file === undefined) throw new Error('the build has no chunk for the lesson')
    const source = withKeptBlocks(readFileSync(path.join(assets, file), 'utf8'))
    // The lesson's chunk, with one more game block: Trace attribution's `attribute`, graded.
    const literal = /JSON\.parse\(`(\[\{.*?\}\])`\)/s
    const patched = source.replace(literal, (whole, blocks: string) => whole.replace(blocks, blocks.replace(/^\[/, '[{"type":"game","id":"gap-hunt","level":"attribute","mode":"graded"},')))
    expect(patched).not.toBe(source)
    served.patches.set(`/assets/${file}`, patched)
    await page.goto(`${ORIGIN}${KEPT_LESSON.route}`)
    const ticket = page.locator('[data-block="game"][data-play="gap-hunt/attribute"][data-mode="graded"]')
    await ticket.getByRole('button', { name: /^(Play|Next level)/ }).click()
    const game = ticket.locator('section[data-game="gap-hunt"]')
    await game.locator('[data-hunt-controls], .es-intro').first().waitFor({ timeout: 60_000 })
    await expect(game).toHaveAttribute('data-mode', 'graded')
    await expect(game.locator('[data-seed]')).toHaveCount(0)
    await expect(page.locator('[data-prove-entry]')).toHaveCount(0)
    // The first run comes once the lesson's ledger is read: it is skipped when it comes, and the guess is then in the dock.
    await expect(async () => {
      const skip = game.locator('[data-intro-skip]')
      if ((await skip.count()) > 0) await skip.first().click()
      await expect(game.locator('[data-hunt-predict]')).toBeVisible({ timeout: 1_000 })
      await expect(game.locator('.es-intro')).toHaveCount(0, { timeout: 1_000 })
    }).toPass({ timeout: 60_000 })
    const seed = await seedNow(page)
    expect(seed).not.toBe(0)
    await caseInList(game, 'attribute', seed, 0)
    await expect(game.locator('[data-hunt-case]')).toHaveText('The step to attribute: 2 of 3')
    for (let at = 1; at < 3; at++) await caseInList(game, 'attribute', seed, at)
    await expect(game.locator('[data-result] [data-result-heading]')).toHaveText('Passed')
  })
})

test.describe('what the learner reads', () => {
  for (const width of [360, 1280]) {
    test(`at ${width} px: the trace says it is synthetic, no line holds a build word, a task id or a level id, and axe is clean in play and at the result`, async ({ page }) => {
      test.setTimeout(180_000)
      await page.setViewportSize({ width, height: 800 })
      await openHunt(page, 'attribute', { met: false })
      await expect(huntGame(page)).toContainText('A synthetic trace')
      await expect(huntGame(page)).toContainText('It is not a measurement of any engine.')
      await expect(huntGame(page).locator('[data-hunt-source]')).toContainText('Traces captured from vLLM on real GPUs are not recorded yet.')
      await page.getByRole('button', { name: 'How to play' }).click()
      const words = await page.locator('main').innerText()
      expect(words).not.toMatch(/\bowner\b|\bpinned\b|\bW\d[ab]?-T\d+\b/i)
      // A level id is code: none is set as a name on the page.
      const codes = await page.locator('main code').allInnerTexts()
      for (const id of ['read', 'graphs', 'gap', 'attribute', 'pinned', 'yours', 'gap-hunt']) expect(codes, `the level id "${id}" as code`).not.toContain(id)
      expect(words).not.toMatch(/\blevel (read|graphs|gap|attribute|pinned|yours)\b/i)
      expect(await bannedOn(page)).toEqual([])
      await page.keyboard.press('Escape')
      const serious = async () =>
        (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()).violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
      expect(await serious(), 'in the first run').toEqual([])
      const intro = huntGame(page).locator('[data-intro-skip]')
      if ((await intro.count()) > 0) await intro.first().click()
      await caseInList(page, 'attribute', 0, 0, { submit: false })
      expect(await serious(), 'in play, in the list').toEqual([])
      await huntGame(page).locator('[data-hunt-submit]').click()
      await expect(verdict(page)).toBeVisible()
      expect(await serious(), 'at the result').toEqual([])
      expect(HUNT_CATEGORY_ORDER.length).toBe(4)
    })
  }
})
