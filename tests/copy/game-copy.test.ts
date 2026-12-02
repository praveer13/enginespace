/*
 * R-T04: every level and stage of the five built games says what it is for, in the engine's words (REDESIGN §2.6 and §2.7, D-063).
 *
 *   - Each level, and each stage of the step loop's full levels, has a title and a goal line in three parts (the aim, what the learner
 *     controls, the number to beat or the pass rule) and an end condition. Its prediction's question and unit are in engine terms, and the
 *     pool's unit is the page.
 *   - Each graded level has a pass-rule sentence, and this file reads the bar from the level (or the session's grade, where the bar lives
 *     there) and finds the same number in the sentence; a practice level has none. A graded level's goal line states the same rule.
 *   - The titles are REDESIGN §2.7's defaults, word for word, except where a rewording against the level's rule is listed below.
 */
import { describe, expect, test } from 'bun:test'
import { GAMES } from '@es/play'
import type { GoalLine } from '@es/play'
import { BENCH_COPY } from '@es/play/broken-bench/copy'
import { INTERVAL_WIDTH_FACTOR, NUMBER_TOLERANCE_PERMILLE } from '@es/play/broken-bench/judge'
import { buildLevel as benchLevel, casesOf } from '@es/play/broken-bench/levels'
import { FLOOR_COPY } from '@es/play/engine-floor/copy'
import { buildLevel as floorLevel, MAP_LEVEL } from '@es/play/engine-floor/levels'
import { LOOP_COPY } from '@es/play/loop/copy'
import { BAR_PERMILLE } from '@es/play/loop/full/close'
import { FULL_COPY } from '@es/play/loop/full/copy'
import { buildFullLevel } from '@es/play/loop/full/levels'
import { POOL_COPY } from '@es/play/pool/copy'
import { copyOf as huntCopy, HUNT_TITLES } from '@es/play/gap-hunt/copy'
import { GAP_HUNT } from '@es/play/gap-hunt/entry'
import { buildLevel as huntLevel } from '@es/play/gap-hunt/levels'
import { PASS_PERCENT } from '@es/play/gap-hunt/score'
import { copyOf, fewestPracticeGoal, SHIFT_TITLES } from '@es/play/shape-shifter/copy'
import { SHAPE_SHIFTER } from '@es/play/shape-shifter/entry'
import { buildLevel as shiftLevel } from '@es/play/shape-shifter/levels'
import type { ShiftLevel } from '@es/play/shape-shifter/types'
import { numel } from '@es/sim/tensor'
import { buildLevel as poolLevel, GRADED as POOL_GRADED } from '@es/play/pool/levels'
import { VERIFIER_COPY } from '@es/play/verifier/copy'
import { buildLevel as verifierLevel } from '@es/play/verifier/levels'
import { verifierGrade } from '@es/play/verifier/session'
import { recipeTv, sweepOfLevel, tokensOf } from '@es/play/verifier/state'
import { GAMMA_MAX } from '@es/play/verifier/types'
import { findBanned } from '@/copy/banned'
import { GAP_WORD } from '@/copy/terms'
import { read } from '../ci/support'
import { houseRun, stateAfter } from '../play/verifier-support'

interface LevelWords {
  readonly title: string
  readonly goal: GoalLine
  readonly prompt: string
  readonly passRule?: string
}

const COPIES: Readonly<Record<string, Readonly<Record<string, LevelWords>>>> = {
  loop: { ...LOOP_COPY, ...FULL_COPY },
  pool: POOL_COPY,
  verifier: VERIFIER_COPY,
  'engine-floor': FLOOR_COPY,
  'broken-bench': BENCH_COPY,
  // Tensor views' words are made from each level's figures (copy.ts is a function of the level): a graded level is read on a dealt seed.
  'shape-shifter': Object.fromEntries(SHAPE_SHIFTER.levels.map((entry) => [entry.id, copyOf(shiftLevel(entry.id, entry.graded ? 1000 : entry.practiceSeed))])),
  // So are Trace attribution's, with the form's word from the terms table, as the page passes it.
  'gap-hunt': Object.fromEntries(GAP_HUNT.levels.map((entry) => [entry.id, huntCopy(huntLevel(entry.id, entry.graded ? 1000 : entry.practiceSeed), GAP_WORD)])),
}

/**
 * How a practice level's goal line states its number, where a game does not say "the number to beat": Tensor views' practice levels match
 * the reference's copies, or its masked lanes, and cannot beat them, so the line states the reference's own count (GAMES.md §4.3).
 */
const NUMBER_STATED: Readonly<Record<string, RegExp>> = {
  'shape-shifter': /^(The reference does it with \d+ cop(y|ies)\.|Match the reference's masked lanes, the fewest any launch can leave; its count shows when you launch\.)$/,
}

/** A goal line's three parts and its end: each a sentence, the end beginning "Ends". */
function expectGoal(where: string, goal: GoalLine, stated?: RegExp): void {
  for (const part of ['aim', 'controls', 'beat', 'ends'] as const) {
    expect([where, part, goal[part].length > 10, /^[A-Z]/.test(goal[part]), goal[part].endsWith('.')]).toEqual([where, part, true, true, true])
  }
  expect([where, goal.controls.startsWith('You ')]).toEqual([where, true])
  expect([where, /^Ends /.test(goal.ends)]).toEqual([where, true])
  expect([where, /number to beat|Passes /.test(goal.beat) || (stated?.test(goal.beat) ?? false)]).toEqual([where, true])
  expect([where, findBanned(Object.values(goal).join(' '))]).toEqual([where, []])
}

/**
 * The level titles that differ from REDESIGN §2.7's defaults, which the brief lets this task reword. Each is a shorter engine name for the
 * same rule, because the default ran past a 360 px screen where the old shell sets a title on one line: in the demo's "Next:" stub
 * (e2e/keyboard-loop.spec.ts), and in Broken benchmark's one row of levels beside its stages (e2e/broken-bench.spec.ts). The goal line and
 * the prompt carry the term the default named.
 */
const REWORDED: Readonly<Record<string, { readonly from: string; readonly title: string }>> = {
  'first-2-slot': { from: 'Refill a freed slot (continuous batching)', title: 'Refill a slot' },
  'first-3-gap': { from: 'The GPU waits: overlap the CPU work (async scheduling)', title: 'Close a bubble' },
  'first-4-par': { from: 'Both levers, against the reference', title: 'Both levers' },
  due: { from: 'Coordinated omission', title: 'From due time' },
  warm: { from: 'Where to cut the warm-up', title: 'Warm-up cut' },
  sure: { from: 'An interval on p99', title: 'p99 interval' },
  court: { from: 'Five mixed reports', title: 'Five reports' },
}

describe('every level and stage of the five built games', () => {
  test('has a title (the registry\'s) and a goal line with its three parts and an end', () => {
    for (const game of GAMES.games) {
      const copy = COPIES[game.id]
      for (const level of game.levels) {
        const words = copy[level.id]
        expect([game.id, level.id, words.title]).toEqual([game.id, level.id, level.title])
        expectGoal(`${game.id}/${level.id}`, words.goal, NUMBER_STATED[game.id])
      }
    }
  })

  test('each stage of the full levels has a title and a goal line too', () => {
    let stages = 0
    for (const [id, level] of Object.entries(FULL_COPY)) {
      const built = buildFullLevel(id, 0)
      for (const world of built.stages) {
        const stage = level.stages[world.id]
        expect([id, world.id, stage === undefined]).toEqual([id, world.id, false])
        if (stage === undefined) continue
        expect(stage.title.length).toBeGreaterThan(3)
        expectGoal(`loop/${id}/${world.id}`, stage.goal)
        stages += 1
      }
    }
    expect(stages).toBe(9)
  })

  test('asks its prediction in engine terms, with an engine unit; the pool counts pages', () => {
    const units = new Set<string>()
    for (const level of Object.values(POOL_COPY)) {
      expect(findBanned(level.predict.ask)).toEqual([])
      units.add(level.predict.unit)
    }
    expect([...units].sort()).toEqual(['KV groups', 'pages'])
    for (const level of Object.values(FULL_COPY)) {
      for (const stage of Object.values(level.stages)) {
        if (stage === undefined) continue
        const p = stage.prediction
        expect(findBanned([p.question, ...('options' in p ? p.options : [p.unit])].join(' '))).toEqual([])
        if ('unit' in p) expect(['µs', 'launches', 'steps', '%']).toContain(p.unit)
      }
    }
  })

  test("takes REDESIGN §2.7's default level titles, and rewords only the ones listed here", () => {
    const rows = read('docs/REDESIGN.md')
      .split('\n')
      .filter((line) => /^\| [^|]*\| `[a-z0-9-]+`( · `[a-z]+`)? \| [^|]+ \| [^|]+ \|$/.test(line))
    const defaults = new Map<string, string>()
    for (const row of rows) {
      const cells = row.split('|').slice(1, -1).map((cell) => cell.trim())
      if (cells[3] === 'unchanged') continue
      const [level, stage] = [...cells[1].matchAll(/`([a-z0-9-]+)`/g)].map((m) => m[1])
      defaults.set(stage === undefined ? level : `${level} · ${stage}`, cells[3])
    }
    const titles = new Map<string, string>()
    // Trace attribution's titles are TR3's design's (item 6), not the table's, and its `graphs` shares an id with the step loop's level.
    for (const [game, copy] of Object.entries(COPIES)) for (const [id, words] of Object.entries(copy)) if (game !== 'gap-hunt' && (game !== 'engine-floor' || defaults.has(id))) titles.set(id, words.title)
    for (const [id, level] of Object.entries(FULL_COPY)) for (const [stage, words] of Object.entries(level.stages)) if (defaults.has(`${id} · ${stage}`)) titles.set(`${id} · ${stage}`, words?.title ?? '')
    for (const [key, title] of defaults) expect([key, titles.get(key)]).toEqual([key, REWORDED[key]?.title ?? title])
    // Each rewording replaces the brief's own default, which the table still holds.
    for (const [key, { from }] of Object.entries(REWORDED)) expect([key, defaults.get(key)]).toEqual([key, from])
  })
})

describe('each graded level states its pass rule, with the bar the level computes', () => {
  test('a pass rule on every graded level and on no practice level, and the goal line states it', () => {
    for (const game of GAMES.games) {
      for (const level of game.levels) {
        const words = COPIES[game.id][level.id]
        expect([game.id, level.id, words.passRule !== undefined]).toEqual([game.id, level.id, level.graded])
        if (words.passRule !== undefined) expect([level.id, words.goal.beat]).toEqual([level.id, words.passRule])
      }
    }
  })

  test("KV page pool: the level's bar", () => {
    for (const id of POOL_GRADED) {
      const bar = poolLevel(id, 0).bar
      expect([id, POOL_COPY[id].passRule?.includes(` ${bar}.`)]).toEqual([id, true])
    }
  })

  test("Step loop's `close`: zero violations and the throughput bar of close.ts", () => {
    expect(FULL_COPY.close.passRule).toContain('zero dependency violations')
    expect(FULL_COPY.close.passRule).toContain(`at least ${BAR_PERMILLE / 10}% of the reference`)
  })

  test("Request path's `map`: the level's one run", () => {
    const attempts = floorLevel(MAP_LEVEL, 0).attempts
    expect(attempts).toBe(1)
    expect(FLOOR_COPY.map.passRule).toContain(`on your ${attempts} run`)
  })

  test("Broken benchmark: the cases a level needs, and the judge's tolerance and width", () => {
    for (const id of ['due', 'warm', 'sure', 'court'] as const) {
      const level = benchLevel(id, 0)
      const rule = BENCH_COPY[id].passRule
      const count = level.needed === casesOf(id) ? `the ${level.needed} case stands` : `at least ${level.needed} of the ${casesOf(id)} reports stand`
      expect([id, rule.includes(count)]).toEqual([id, true])
      expect([id, rule.includes(`within ${NUMBER_TOLERANCE_PERMILLE / 10}%`), rule.includes(`at most ${INTERVAL_WIDTH_FACTOR} times as wide`)]).toEqual([id, true, true])
    }
  })

  test("Rejection sampler: the bars its grade computes, read by playing them", () => {
    // `exact`: the reference's residual is at distance exactly 0, and that is the run that passes.
    const exact = houseRun('exact', 0)
    expect([verifierGrade(exact).ok, recipeTv(exact)?.num]).toEqual([true, 0n])
    expect(VERIFIER_COPY.exact.passRule).toContain('exactly 0')
    // `chain`: the widest relative miss that still passes, over predictions a thousandth apart, rounds to the sentence's per cent.
    const level = verifierLevel('chain', 1)
    const truth = Number(tokensOf(level).num) / Number(tokensOf(level).den)
    let widest = 0
    for (let p = Math.floor(truth * 950); p <= Math.ceil(truth * 1050); p++) {
      if (verifierGrade(stateAfter(level, { t: 'commit', prediction: p }, { t: 'submit' })).ok) widest = Math.max(widest, Math.abs(p / 1000 - truth) / truth)
    }
    expect(VERIFIER_COPY.chain.passRule).toContain(`within ${Math.round(widest * 100)}%`)
    // `gamma`: the best draft length passes and no other does, so the rule names no number but the best.
    const gamma = verifierLevel('gamma', 0)
    const { best } = sweepOfLevel(gamma)
    const passing = Array.from({ length: GAMMA_MAX }, (_, i) => i + 1).filter((k) => verifierGrade(stateAfter(gamma, { t: 'gamma', k }, { t: 'submit' })).ok)
    expect(passing).toEqual([best])
    expect(VERIFIER_COPY.gamma.passRule).toContain('the best speedup')
  })
})

/*
 * W2b-T28: Tensor views' copy (`packages/play/shape-shifter/copy.ts`) is a function of its level, not a table of constants, because every
 * figure it prints is the level's own (GAMES.md §4.3: "a sentence that quotes one of them reads it from the level, so a different draw
 * changes no copy"). These tests read its entry; W2-T14's registration added it to `COPIES` above as well.
 */
describe('Tensor views: every level has a title, a goal line and its pass rule, with the figures the level computes', () => {
  /** The levels read: each practice seed, and three dealt seeds of each level. */
  const levels: readonly ShiftLevel[] = SHAPE_SHIFTER.levels.flatMap((entry) => [entry.practiceSeed, 1000, 1001, 1002].map((seed) => shiftLevel(entry.id, seed)))

  /** The figures a level's own sentences may print: its shapes, its counts, its cap and the number of targets it needs. */
  function figuresOf(level: ShiftLevel): Set<number> {
    // 0 is the engine's name of a thing: "stride 0" is what an expanded dimension has.
    const out = new Set<number>([level.needed, 0])
    if (level.kind === 'layout' && level.attemptCap !== null) out.add(level.attemptCap)
    if (level.kind === 'grid') {
      out.add(level.cap)
      for (const task of level.tasks) {
        out.add(task.least)
        for (const d of task.shape) out.add(d)
      }
      return out
    }
    for (const task of level.tasks) {
      out.add(task.copies)
      for (const d of task.goal.shape) out.add(d)
      for (const d of task.start.shape) out.add(d)
      out.add(numel(task.goal.shape))
      out.add((task.goal.shape[0] ?? 1) * (task.goal.shape[2] ?? 1))
    }
    return out
  }

  const wordsOf = (level: ShiftLevel): string[] => {
    const words = copyOf(level)
    return [...Object.values(words.goal), words.prompt, words.predict.ask, words.passRule ?? '', words.practiceRule ?? '']
  }

  test('the title is the registry\'s, and the goal line has its three parts and an end, in the engine\'s words', () => {
    for (const level of levels) {
      const words = copyOf(level)
      const where = `shape-shifter/${level.id}/${level.seed}`
      expect([where, words.title]).toEqual([where, SHAPE_SHIFTER.levels.find((entry) => entry.id === level.id)?.title])
      expect([where, SHIFT_TITLES[level.id]]).toEqual([where, words.title])
      for (const part of ['aim', 'controls', 'beat', 'ends'] as const) {
        expect([where, part, words.goal[part].length > 10, /^[A-Z]/.test(words.goal[part]), words.goal[part].endsWith('.')]).toEqual([where, part, true, true, true])
      }
      expect([where, words.goal.controls.startsWith('You '), /^Ends /.test(words.goal.ends)]).toEqual([where, true, true])
      expect([where, findBanned(wordsOf(level).join(' '))]).toEqual([where, []])
    }
  })

  test('a pass rule on a graded level and a practice rule on a practice level, and the goal line states the one it has', () => {
    for (const level of levels) {
      const words = copyOf(level)
      const where = `shape-shifter/${level.id}/${level.seed}`
      expect([where, words.passRule !== undefined, words.practiceRule !== undefined]).toEqual([where, level.graded, !level.graded])
      if (words.passRule !== undefined) expect([where, words.goal.beat]).toEqual([where, words.passRule])
      else expect([where, /^(The reference |Match the reference's )/.test(words.goal.beat)]).toEqual([where, true])
      if (level.graded) expect([where, /^Passes /.test(words.goal.beat)]).toEqual([where, true])
    }
  })

  test("each pass rule holds the bar its level computes: the targets it needs, the reference's copies and its least masked lanes", () => {
    for (const level of levels) {
      const words = copyOf(level)
      const where = `shape-shifter/${level.id}/${level.seed}`
      if (level.kind === 'layout') {
        if (level.graded) expect([where, words.passRule?.includes(`on each of ${level.needed} new targets`)]).toEqual([where, true])
        else expect([where, words.practiceRule?.endsWith(`: ${level.tasks[0].copies}.`)]).toEqual([where, true])
      } else if (level.graded) {
        expect([where, words.passRule?.includes(`on each of ${level.needed} new tensors`)]).toEqual([where, true])
        expect([where, words.goal.ends.includes(`all ${level.needed} tensors`)]).toEqual([where, true])
      } else {
        // The practice goal line does not hold the answer of the guess that asks for the reference's masked lanes: it says to match them, and the count comes at the launch.
        expect([where, words.practiceRule?.endsWith(`: ${level.tasks[0].least}.`), words.goal.beat.includes(String(level.tasks[0].least))]).toEqual([where, true, false])
      }
    }
  })

  test('the copy holds no digit of its own: every figure in it is one of the level\'s', () => {
    for (const level of levels) {
      const allowed = figuresOf(level)
      for (const sentence of wordsOf(level)) {
        for (const match of sentence.matchAll(/\d+/g)) expect([level.id, level.seed, sentence, allowed.has(Number(match[0]))]).toEqual([level.id, level.seed, sentence, true])
      }
    }
  })

  test('a different draw changes the figures a sentence quotes, and nothing else', () => {
    const a = copyOf(shiftLevel('views', 30))
    const b = copyOf(shiftLevel('views', 31))
    expect(a.goal.aim).not.toBe(b.goal.aim)
    expect(a.goal.aim.replace(/\d+/g, '#')).toBe(b.goal.aim.replace(/\d+/g, '#'))
    expect(a.goal.controls).toBe(b.goal.controls)
  })

  test("the practice goal lines are GAMES.md §4.3's, word for word", () => {
    const goal = (id: string) => copyOf(shiftLevel(id, SHAPE_SHIFTER.levels.find((entry) => entry.id === id)?.practiceSeed ?? 0)).goal
    expect(goal('views')).toEqual({
      aim: 'Read this tensor column by column, as one row of 24 elements, with as few copies as you can.',
      controls:
        'You choose one operation at a time: `transpose` swaps two dimensions, `view` reads the buffer as another shape, `reshape` does that or copies and `contiguous()` copies into row order.',
      beat: 'The reference does it with 1 copy.',
      ends: 'Ends when your tensor matches the target.',
    })
    expect(goal('stride-zero').aim).toBe('Make a [4, 6] tensor whose every row is this row of 6, and that you can write to.')
    expect(goal('three-d').aim).toBe("Turn the projection's [4, 8] output into one contiguous block per head, [2, 4, 4]: heads, tokens, head size.")
    expect(goal('grid').aim).toBe('Cover every element of this [12, 20] tensor exactly once, with as few masked lanes as you can, in at most 6 programs.')
    expect(goal('grid').beat).toBe("Match the reference's masked lanes, the fewest any launch can leave; its count shows when you launch.")
  })

  test("`fewest`'s pass rule is the fix round's: copies equal the reference's on each of 3 new targets, and no view was refused", () => {
    const words = copyOf(shiftLevel('fewest', 1000))
    expect(words.passRule).toBe("Passes when, on each of 3 new targets, your copies equal the reference's and no `view` was refused.")
    expect(words.goal.controls).toBe(
      'You choose one operation at a time: `view` reads the buffer as another shape, `transpose` swaps two dimensions, `permute` reorders the dimensions and `contiguous()` copies into row order. There is no undo, a `view` the strides cannot express fails that target, and so does the 12th operation without the layout.',
    )
    expect(words.goal.ends).toBe('Ends when each of the 3 targets is reached or has failed.')
  })

  test("`fewest` in practice says what practice has: the same targets each time, and Undo, which takes a refused `view` back", () => {
    const level = shiftLevel('fewest', SHAPE_SHIFTER.levels.find((entry) => entry.id === 'fewest')?.practiceSeed ?? -1)
    if (level.kind !== 'layout') throw new Error('fewest is a layout level')
    const goal = fewestPracticeGoal(level.offered, level.needed)
    expect(goal).toEqual({
      aim: 'Reach each target with as few copies as you can.',
      controls:
        'You choose one operation at a time: `view` reads the buffer as another shape, `transpose` swaps two dimensions, `permute` reorders the dimensions and `contiguous()` copies into row order. In practice the targets are the same each time and Undo takes a move back: a `view` the strides cannot express fails that target until you undo it, and so does the 12th operation without the layout.',
      beat: "Practice is not graded. The graded rule: Passes when, on each of 3 new targets, your copies equal the reference's and no `view` was refused.",
      ends: 'Ends when each of the 3 targets is reached or has failed.',
    })
    const words = Object.values(goal).join(' ')
    // "new targets" is said of the graded run alone, and undo is never denied.
    expect([/no undo/i.test(words), words.split('new targets').length - 1, goal.beat.indexOf('new targets') > goal.beat.indexOf('The graded rule:')]).toEqual([false, 1, true])
    expect(findBanned(words)).toEqual([])
  })
})

/*
 * W2b-T100: Trace attribution's copy (`packages/play/gap-hunt/copy.ts`) is a function of its level and of the form's word, which the page reads
 * from `GAP_WORD` of src/copy/terms.ts, because a pure package may not import it. The game is not registered yet (W2-T20 adds it to `COPIES`
 * above), so its entry is read here.
 */
describe('Trace attribution: every level has a title, a goal line and its pass rule, with the word of the form from the terms table', () => {
  /** Each level on its practice seed, and on three dealt seeds. */
  const levels = GAP_HUNT.levels.flatMap((entry) => [0, 1000, 1001, 1002].map((seed) => huntLevel(entry.id, seed)))

  test("the title is the registry's and the copy table's, and the goal line has its three parts and an end, in the engine's words", () => {
    for (const level of levels) {
      const words = huntCopy(level, GAP_WORD)
      const where = `gap-hunt/${level.id}/${level.seed}`
      expect([where, words.title]).toEqual([where, GAP_HUNT.levels.find((entry) => entry.id === level.id)?.title])
      expect([where, HUNT_TITLES[level.id]]).toEqual([where, words.title])
      expectGoal(where, words.goal)
      expect([where, findBanned([words.prompt, words.predict?.ask ?? '', words.passRule ?? '', words.practiceRule ?? ''].join(' '))]).toEqual([where, []])
    }
  })

  test('a pass rule on a graded run and a practice rule on every other, and the goal line states the one it has', () => {
    for (const level of levels) {
      const words = huntCopy(level, GAP_WORD)
      const where = `gap-hunt/${level.id}/${level.seed}`
      expect([where, words.passRule !== undefined, words.practiceRule !== undefined]).toEqual([where, level.graded, !level.graded])
      if (words.passRule !== undefined) expect([where, words.goal.beat]).toEqual([where, words.passRule])
      else expect([where, words.goal.beat.includes('Passes in practice') || words.goal.beat.includes('Practice is not graded')]).toEqual([where, true])
    }
  })

  test("each pass rule holds the bar the session computes: the steps a graded run holds and the share of the step's ns", () => {
    for (const level of levels) {
      const words = huntCopy(level, GAP_WORD)
      const where = `gap-hunt/${level.id}/${level.seed}`
      if (level.graded) expect([where, words.passRule?.includes(`on each of ${level.needed} new steps`)]).toEqual([where, true])
      if (level.id === 'attribute') {
        expect([where, (words.passRule ?? words.practiceRule ?? '').includes(`at least ${PASS_PERCENT}% of the step's ns`)]).toEqual([where, true])
      }
    }
  })

  test("the lesson block's bar is never printed beside the game's: no line names the other rule", () => {
    for (const level of levels) {
      const words = huntCopy(level, GAP_WORD)
      expect([level.id, JSON.stringify(words).includes('90%')]).toEqual([level.id, false])
    }
  })

  test("the form's word is the key's: the `attribute` goal line lists the four categories with it", () => {
    const words = huntCopy(huntLevel('attribute', 1000), GAP_WORD)
    expect(words.goal.aim).toBe(`Put every nanosecond of the step in one category: kernel, copy-only, ${GAP_WORD} or both idle.`)
    expect(words.passRule).toBe("Passes when, on each of 3 new steps, at least 95% of the step's ns are in the right category and the cause is right.")
  })
})
