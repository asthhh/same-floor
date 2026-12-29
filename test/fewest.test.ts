import { beforeAll, describe, expect, it } from 'vitest'
import loadHighs from 'highs'
import { Board, limits } from '../src/core/board.ts'
import { check } from '../src/core/check.ts'
import { makePlan, solveHours } from '../src/core/week.ts'
import type { Ask, School } from '../src/core/types.ts'
import { randomSchool } from './random.ts'

/** Tries every possible seating of a tiny school, one block of periods at a time. */
function byHand(school: School, ask: Ask): { stuck: number; moves: number } {
  const board = new Board(school)
  const lim = limits(board, ask, () => 0)
  let stuck = 0
  let moves = 0
  for (const block of board.blocks) {
    let best = [Infinity, Infinity]
    const taken = new Map<string, number>()
    const go = (i: number, s: number, m: number) => {
      if (s > best[0] || (s === best[0] && m >= best[1])) return
      if (i === block.lessons.length) return void (best = [s, m])
      const l = block.lessons[i]
      const home = board.home[l]
      const mustGo = !lim.may[l].includes(home)
      const rooms = lim.frozen[l] ? [home] : [...new Set([home, ...lim.may[l]])]
      for (const r of rooms) {
        const cells = board.times[l].map(t => `${t} ${r}`)
        if (cells.some(c => taken.has(c))) continue
        cells.forEach(c => taken.set(c, l))
        go(i + 1, s + (r === home && mustGo ? 1 : 0), m + (r === home ? 0 : 1))
        cells.forEach(c => taken.delete(c))
      }
    }
    go(0, 0, 0)
    stuck += best[0]
    moves += best[1]
  }
  return { stuck, moves }
}

describe('the smallest number of moves', () => {
  it('is what trying every seating by brute force gives', () => {
    let hard = 0
    for (let seed = 1; seed <= 400; seed++) {
      const { school, ask } = randomSchool(seed, { rooms: 5, floors: 2, days: 1, periods: 4, full: 0.75, doubles: 0.2 })
      const plan = makePlan(school, ask)
      const truth = byHand(school, ask)
      expect({ seed, stuck: plan.stuck.length, moves: plan.moves.length }).toEqual({ seed, ...truth })
      expect(plan.proven).toBe(true)
      expect(check(school, ask, plan)).toEqual([])
      if (plan.hours.some(h => h.gives > 1)) hard++
    }
    // The easy cases (one swap) would hide mistakes: make sure the longer chains were met too.
    expect(hard).toBeGreaterThan(20)
  })
})

describe('against another program', () => {
  let highs: Awaited<ReturnType<typeof loadHighs>>
  beforeAll(async () => {
    highs = await loadHighs()
  })

  /** The same question asked of HiGHS, a well-known open-source optimiser. */
  function byHighs(school: School, ask: Ask): { stuck: number; moves: number } {
    const board = new Board(school)
    const lim = limits(board, ask, () => 0)
    let stuck = 0
    let moves = 0
    for (const block of board.blocks) {
      const cost: string[] = []
      const rows: string[] = []
      const names: string[] = []
      const inCell = new Map<string, string[]>()
      for (const l of block.lessons) {
        const home = board.home[l]
        const mustGo = !lim.may[l].includes(home)
        const rooms = lim.frozen[l] ? [home] : [...new Set([home, ...lim.may[l]])]
        const xs = rooms.map(r => {
          const x = `x${l}_${r}`
          names.push(x)
          cost.push(r === home ? (mustGo ? `1000 ${x}` : `0 ${x}`) : `1 ${x}`)
          for (const t of board.times[l]) {
            const c = `${t}_${r}`
            inCell.set(c, [...(inCell.get(c) ?? []), x])
          }
          return x
        })
        rows.push(` one${l}: ${xs.join(' + ')} = 1`)
      }
      for (const [c, xs] of inCell) if (xs.length > 1) rows.push(` cell${c}: ${xs.join(' + ')} <= 1`)
      const lp = `Minimize\n obj: ${cost.join(' + ')}\nSubject To\n${rows.join('\n')}\nBinary\n ${names.join(' ')}\nEnd`
      const got = highs.solve(lp)
      expect(got.Status).toBe('Optimal')
      const v = Math.round(got.ObjectiveValue)
      stuck += Math.floor(v / 1000)
      moves += v % 1000
    }
    return { stuck, moves }
  }

  it('agrees on 300 bigger schools with double lessons, two people and rooms out of use', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const { school, ask } = randomSchool(seed * 7919, { rooms: 14, floors: 3, days: 2, periods: 5, full: 0.8, doubles: 0.12 })
      const plan = makePlan(school, ask)
      expect({ seed, stuck: plan.stuck.length, moves: plan.moves.length }).toEqual({ seed, ...byHighs(school, ask) })
      expect(plan.proven).toBe(true)
      expect(check(school, ask, plan)).toEqual([])
    }
  }, 120_000)
})

describe('one floor a day', () => {
  it('stays on the floor that needs the fewest changes', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const { school, ask } = randomSchool(seed, { rooms: 9, floors: 3, days: 3, periods: 4, full: 0.7, doubles: 0 })
      const once: Ask = { ...ask, people: ask.people.slice(0, 1).map(p => ({ ...p, stairs: 'once' as const })) }
      const board = new Board(school)
      const plan = makePlan(school, once)
      expect(check(school, once, plan)).toEqual([])
      const { tally } = solveHours(board, once)
      expect(plan.moves.length).toBe(tally.moves)
      expect(plan.stuck.length).toBe(tally.stuck)
    }
  })
})
