/*
 * Trace attribution's browser tests share these (e2e/gap-hunt.spec.ts, e2e/gap-hunt-sizes.spec.ts): a test build of the site, served to
 * the page by `context.route` (so no server runs, and a request to any other origin fails the test), and the moves a learner makes with a
 * pointer, read from the reference's answer (e2e/support/walks.ts, `huntPlan`).
 *
 * `ES_E2E_CPU_THROTTLE=4` runs every page with its processor four times slower (CDP), as DC-H's run under load asks.
 *
 * The build is made with `VITE_ES_TEST_HOOKS=1`, a test build: the game leaves its seed out of the page (`seedInPage: false`) and a test reads
 * it through `window.__esSeed`, and the trace viewer reports what each frame drew (`window.__esTrace`). Every other line of it is the site.
 */
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { test as base, expect } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'
import { build } from 'vite'
import type { HuntLevelId } from '../../packages/play/gap-hunt/types'
import { HUNT_CATEGORY_ORDER } from '../../packages/play/gap-hunt/types'
import { huntPlan } from './walks'

const root = path.resolve(import.meta.dirname, '../..')
export const ORIGIN = 'http://localhost:4178'
const TYPES: Record<string, string> = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.html': 'text/html',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain',
  '.webmanifest': 'application/manifest+json',
}

let dist = ''

/** Builds the test build once for the file. Call at the top of a spec. */
export function useTestBuild(): void {
  base.beforeAll(async () => {
    base.setTimeout(300_000)
    dist = mkdtempSync(path.join(tmpdir(), 'es-gap-hunt-'))
    process.env.VITE_ES_TEST_HOOKS = '1'
    await build({ root, configFile: path.join(root, 'vite.config.ts'), logLevel: 'error', build: { outDir: dist, emptyOutDir: true } })
  })
  base.afterAll(() => {
    if (dist) rmSync(dist, { recursive: true, force: true })
  })
}

/** The build's folder, for a test that patches one of its chunks. */
export const builtDist = (): string => dist

/** How long to hold a request for an asset whose path matches, to stand for a slow connection. */
export interface Held {
  readonly path: RegExp
  readonly ms: number
}

/** Each test is served the build, and fails on a request that leaves the origin and on any error the page throws or logs. */
export const test = base.extend<{ served: { held: Held[]; patches: Map<string, string> } }>({
  served: [
    async ({ context, page }, use) => {
      const errors: string[] = []
      page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`))
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(`console: ${message.text()}`)
      })
      // A run that stands for a busy machine (DC-H: 20 of 20 under CDP throttling 4x) slows every page's processor by this rate.
      const rate = Number(process.env.ES_E2E_CPU_THROTTLE ?? '1')
      if (rate > 1) await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate })
      const strays: string[] = []
      const served = { held: [] as Held[], patches: new Map<string, string>() }
      await context.route('**/*', async (route) => {
        const url = new URL(route.request().url())
        if (url.origin !== ORIGIN) {
          strays.push(url.href)
          return route.abort()
        }
        const hold = served.held.find((held) => held.path.test(url.pathname))
        if (hold !== undefined) await new Promise((resolve) => setTimeout(resolve, hold.ms))
        const patched = served.patches.get(url.pathname)
        if (patched !== undefined) return route.fulfill({ body: patched, contentType: 'text/javascript' })
        let file = path.join(dist, decodeURIComponent(url.pathname))
        if (!existsSync(file) || statSync(file).isDirectory()) file = path.join(dist, 'index.html')
        return route.fulfill({ body: readFileSync(file), contentType: TYPES[path.extname(file)] ?? 'application/octet-stream' })
      })
      await use(served)
      expect(strays, 'requests that left the origin').toEqual([])
      expect(errors, 'errors on the page').toEqual([])
    },
    { auto: true },
  ],
})

export { expect }

/** The game on the page. */
export const huntGame = (page: Page | Locator): Locator => page.locator('section[data-game="gap-hunt"]')

/** Opens a level of the game on its own page, with the first run met or not, and waits for its controls. */
export async function openHunt(page: Page, level: HuntLevelId, options: { met?: boolean; mode?: 'prove' } = {}): Promise<void> {
  if (options.met !== false) {
    const parts = ['cpu-lane', 'cuda-calls', 'gpu-lane', 'correlation', 'span-table', 'cuda-graph', 'node-level', 'gap', 'cause', 'cpu-gap', 'unaccounted']
    await page.addInitScript((list) => localStorage.setItem('es:intro', JSON.stringify({ 'gap-hunt': list })), parts)
  }
  await page.goto(`${ORIGIN}/play/gap-hunt?level=${level}${options.mode === 'prove' ? '&mode=prove' : ''}`)
  if (options.mode !== 'prove') await huntGame(page).locator(options.met === false ? '.es-intro, [data-hunt-controls]' : '[data-hunt-controls]').first().waitFor({ timeout: 60_000 })
  await page.evaluate(() => document.fonts.ready)
}

/** The seed of the run on the page: the test hook's, since the page holds none. */
export const seedNow = (page: Page): Promise<number> =>
  page.evaluate(() => {
    const seed = window.__esSeed?.()
    if (seed === undefined || seed === null) throw new Error('the test build gives no seed hook')
    return seed
  })

/** The practice seed of the page (data-seed) or the hook's, whichever the page has. */
export async function seedOfPage(page: Page): Promise<number> {
  const attribute = await huntGame(page).getAttribute('data-seed')
  return attribute === null ? seedNow(page) : Number(attribute)
}

/** The guess of a case, by pointer: a category plate, then Commit. */
export async function guessByPointer(scope: Page | Locator, category: number): Promise<void> {
  // A press at the spot of the one before it, within 0.8 s, on a control that came up there in between, is ignored (DC-A): a learner's
  // hand takes longer than that from Start or Submit to the next step's guess, and so does this one.
  await new Promise((resolve) => setTimeout(resolve, 850))
  await scope.locator(`[data-hunt-predict] [data-cat="${HUNT_CATEGORY_ORDER[category]}"]`).click()
  await scope.locator('[data-hunt-commit]').click()
  await expect(scope.locator('[data-hunt-predict]')).toHaveCount(0)
}

/** Shows the list, if the lanes are on. */
export async function listOn(scope: Page | Locator): Promise<void> {
  const button = scope.locator('[data-trace-mode="list"]')
  if ((await button.getAttribute('aria-pressed')) !== 'true') await button.click()
  await scope.locator('[data-trace-list]').waitFor()
}

/** One case played in the list by pointer, as the reference answers it: each stretch the level marks, the cause, then Submit. */
export async function caseInList(scope: Page | Locator, level: HuntLevelId, seed: number, at: number, options: { submit?: boolean; leave?: number } = {}): Promise<void> {
  const plan = huntPlan(level, seed, at)
  if (level !== 'read' && level !== 'graphs') await guessByPointer(scope, plan.guess)
  await listOn(scope)
  for (const row of plan.marked.slice(0, plan.marked.length - (options.leave ?? 0))) {
    await scope.locator(`[data-trace-list] [data-stretch="${row}"] [data-cat="${plan.rows[row].category}"]`).click()
    await expect(scope.locator(`[data-trace-list] [data-stretch="${row}"]`)).toHaveAttribute('data-category', plan.rows[row].category)
  }
  if (plan.cause !== null) await scope.locator(`[data-trace-list] [data-cause-span="${plan.cause}"]`).click()
  if (options.submit !== false) await scope.locator('[data-hunt-submit]').click()
}

/** The boxes of what a learner reads and presses, by name, rounded to the pixel: to hold that nothing moves (DC-A). */
export async function boxesOf(page: Page, selectors: Readonly<Record<string, string>>): Promise<Record<string, string>> {
  return page.evaluate((all) => {
    const out: Record<string, string> = {}
    for (const [name, selector] of Object.entries(all)) {
      const element = document.querySelector(selector)
      if (element === null) {
        out[name] = 'absent'
        continue
      }
      const r = element.getBoundingClientRect()
      out[name] = [r.left, r.top, r.width, r.height].map((n) => Math.round(n)).join(',')
    }
    return out
  }, selectors)
}

/** Whether the element is wholly inside the viewport and is itself what is drawn at its centre (DC-B). */
export async function wholeAndTop(target: Locator): Promise<{ whole: boolean; top: boolean; box: string }> {
  return target.evaluate((element) => {
    const r = element.getBoundingClientRect()
    const whole = r.width > 0 && r.height > 0 && r.left >= -0.5 && r.top >= -0.5 && r.right <= window.innerWidth + 0.5 && r.bottom <= window.innerHeight + 0.5
    const hit = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2)
    const owner = element.closest('label') ?? element
    const top = hit !== null && (owner.contains(hit) || hit.contains(owner) || element.contains(hit))
    return { whole, top, box: [r.left, r.top, r.width, r.height].map((n) => Math.round(n)).join(',') }
  })
}

/** The animations and transitions running in the game now (DC-G). */
export const running = (page: Page): Promise<string[]> =>
  page.evaluate(() =>
    document
      .getAnimations()
      .filter((animation) => animation.playState === 'running')
      .map((animation) => {
        const target = (animation.effect as KeyframeEffect | null)?.target
        return `${animation.constructor.name} on ${target instanceof Element ? `${target.tagName.toLowerCase()}.${target.className}` : 'nothing'}`
      }),
  )
