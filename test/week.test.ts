import { describe, expect, it } from 'vitest'
import { Board } from '../src/core/board.ts'
import { check } from '../src/core/check.ts'
import { whatToFix } from '../src/core/fix.ts'
import { fromLink, toLink } from '../src/core/link.ts'
import { ready } from '../src/core/ready.ts'
import { flights } from '../src/core/stairs.ts'
import { makePlan } from '../src/core/week.ts'
import { why } from '../src/core/why.ts'
import type { Ask, Lesson, Person, Room, School } from '../src/core/types.ts'
import sample from '../src/data/sample.json'

const school = sample as School
const classes = [...new Set(school.lessons.flatMap(l => l.classes))]
const mine = (c: string) => school.lessons.filter(l => l.classes.includes(c) && (l.part ?? '1') === '1').map(l => l.id)
const person = (c: string): Person => ({ id: c, stairs: 'never', lessons: mine(c) })

describe('the school the page opens with', () => {
  it('has nobody in two places at once and nobody without a place', () => {
    const busy = new Map<string, string>()
    const kind = new Map(school.rooms.map(r => [r.id, r]))
    for (const l of school.lessons) {
      const r = kind.get(l.room!)!
      expect(r.seats).toBeGreaterThanOrEqual(l.size!)
      if (l.needs) expect(r.kind).toBe(l.needs)
      for (let i = 0; i < l.span; i++) {
        const at = `${l.day} ${l.period + i}`
        for (const who of [l.teachers[0], `${l.classes[0]}/${l.part ?? ''}`, ...(r.kind === 'gym' ? [] : [r.id])]) {
          expect(busy.get(`${at} ${who}`)).toBeUndefined()
          busy.set(`${at} ${who}`, l.id)
        }
      }
    }
  })

  it('brings 9B down with a plan that passes the check', () => {
    const ask: Ask = { people: [person('9B')] }
    const plan = makePlan(school, ask)
    expect(check(school, ask, plan)).toEqual([])
    expect(plan.proven && plan.tellProven).toBe(true)
    expect(flights(school, mine('9B'), plan)).toBeLessThan(flights(school, mine('9B')) / 5)
    // One lab on the top floor is the only thing left up there.
    expect(plan.stuck.map(s => [school.lessons.find(l => l.id === s.lesson)!.needs, s.why])).toEqual([['physics lab', 'none']])
  })

  it('leaves alone whoever it is told to', () => {
    const first = makePlan(school, { people: [person('9B')] })
    const ask: Ask = { people: [person('9B')], spared: [first.tell[0]], closed: ['102'], pinned: [first.moves.filter(m => !m.must)[0].lesson] }
    const plan = makePlan(school, ask)
    expect(check(school, ask, plan)).toEqual([])
    expect(plan.tell).not.toContain(first.tell[0])
    expect(plan.moves.every(m => m.to !== '102')).toBe(true)
  })

  it('gives reasons that can be checked by hand', () => {
    const ask: Ask = { people: [person('9B')] }
    const board = new Board(school)
    const plan = makePlan(school, ask, board)
    for (const h of plan.hours) {
      for (const { rooms } of why(board, ask, plan, h)) {
        expect(rooms.length).toBeGreaterThan(0)
        const empty = rooms.some(r => r.by === null)
        const oneSwap = rooms.some(r => r.by !== null && !r.frozen && r.couldGo.length > 0)
        if (h.must.length === 1) expect(h.gives).toBe(empty ? 0 : oneSwap ? 1 : Math.max(2, h.gives))
      }
    }
  })
})

describe('any class, any day', () => {
  it('says the same as making the plan', () => {
    for (const r of ready(school, classes.map(person))) {
      const plan = makePlan(school, { people: [person(r.id)] })
      expect([r.stuck, r.gives]).toEqual([plan.stuck.length, plan.moves.filter(m => !m.must).length])
    }
  })

  it('finds that trading the physics lab for a room downstairs settles the rest', () => {
    const { now, fixes } = whatToFix(school, classes.map(person))
    expect(now.stuck).toBeGreaterThan(0)
    expect(fixes[0]).toMatchObject({ kind: 'trade', up: '301', stuck: 0, clear: classes.length })
  })
})

describe('a tiny school where the answer is known', () => {
  const room = (id: string, floor: number, seats = 30, kind = ''): Room => ({ id, floor, seats, kind, stepFree: floor === 0, lend: true })
  const lesson = (id: string, r: string, size = 25, needs = ''): Lesson => ({ id, day: 0, period: 0, span: 1, classes: [id], subject: 'x', teachers: [], room: r, needs, size })
  const day = (rooms: Room[], lessons: Lesson[]): School => ({ name: '', days: ['Monday'], periods: 1, rooms, lessons })
  const ask: Ask = { people: [{ id: 'p', stairs: 'never', lessons: ['A'] }] }
  const moves = (s: School, a = ask) => makePlan(s, a).moves.map(m => `${m.lesson} ${m.from} to ${m.to}`).sort()

  it('takes the empty room when there is one', () => {
    expect(moves(day([room('1', 0), room('2', 0), room('9', 1)], [lesson('A', '9'), lesson('B', '1')]))).toEqual(['A 9 to 2'])
  })
  it('swaps when all rooms are taken', () => {
    expect(moves(day([room('1', 0), room('9', 1)], [lesson('A', '9'), lesson('B', '1')]))).toEqual(['A 9 to 1', 'B 1 to 9'])
  })
  it('goes round three classes when a plain swap does not fit', () => {
    // B is too big for room 9, C is not.
    const s = day([room('1', 0), room('8', 1), room('9', 1, 20)], [lesson('A', '9', 18), lesson('B', '1', 28), lesson('C', '8', 15)])
    expect(moves(s)).toEqual(['A 9 to 1', 'B 1 to 8', 'C 8 to 9'])
  })
  it('admits it when the only lab is upstairs', () => {
    const s = day([room('1', 0), room('9', 1, 30, 'lab')], [lesson('A', '9', 25, 'lab')])
    expect(makePlan(s, ask)).toMatchObject({ moves: [], stuck: [{ lesson: 'A', why: 'none' }], proven: true })
  })
  it('keeps somebody who climbs once a day on one floor', () => {
    const s = day([room('1', 0), room('7', 1), room('8', 1), room('9', 2)], [lesson('A', '9'), { ...lesson('A2', '7'), period: 1 }, { ...lesson('A3', '8'), period: 2 }])
    const p = makePlan({ ...s, periods: 3 }, { people: [{ id: 'p', stairs: 'once', lessons: ['A', 'A2', 'A3'] }] })
    expect(p.floors.p).toEqual([1])
    expect(p.moves).toHaveLength(1)
  })
})

describe('links', () => {
  it('carry the changes and survive nothing else', async () => {
    const note = { school: 'School 21', who: '5A', days: ['Monday', 'Вторник'], rows: [[0, 2, 1, 'Literature', '', '104', '305'], [1, 0, 2, 'Қазақ тілі', '1', '101', '204']] as [number, number, number, string, string, string, string][], until: '2027-02-12' }
    const code = await toLink(note)
    expect(code).toMatch(/^[\w-]+$/)
    expect(await fromLink(code)).toEqual(note)
    expect(await fromLink(code.slice(0, -5))).toBeNull()
    expect(await fromLink('hello')).toBeNull()
  })
})
