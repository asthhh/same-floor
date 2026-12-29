import { Board, limits, type Block, type Limits } from './board.ts'
import { Search, type Fewest, type Way } from './search.ts'
import type { Ask, Hour, Move, Plan, School, Stuck } from './types.ts'

/** What the search found out about one block of periods. */
interface Found {
  block: Block
  search: Search
  must: number[]
  moves: number
  proven: boolean
  stuck: { lesson: number; why: Stuck['why'] }[]
}

/** Seats the lessons that have to move. When not all of them can be, as many as possible. */
function solveBlock(board: Board, lim: Limits, block: Block): Found {
  const search = new Search(board, lim, block)
  const stuck: Found['stuck'] = []
  const must: number[] = []
  for (const l of search.misplaced()) {
    if (lim.frozen[l]) stuck.push({ lesson: l, why: 'pinned' })
    else if (lim.may[l].length === 0) stuck.push({ lesson: l, why: 'none' })
    else must.push(l)
  }
  // All of them, or every choice without one, without two … The largest group that works wins,
  // and among groups of the same size the one with the fewest moves.
  let sure = true
  for (let size = must.length; ; size--) {
    let best: { some: number[]; fewest: Fewest } | null = null
    for (const some of choose(must, size)) {
      const fewest = search.fewest(some)
      if (fewest === 'not found') sure = false
      else if (fewest !== 'never' && (!best || fewest.moves < best.fewest.moves)) best = { some, fewest }
    }
    if (!best) continue
    for (const l of must) if (!best.some.includes(l)) stuck.push({ lesson: l, why: 'full' })
    return { block, search, must: best.some, moves: best.fewest.moves, proven: best.fewest.proven && sure, stuck }
  }
}

function* choose(all: number[], size: number, from = 0, got: number[] = []): Generator<number[]> {
  if (got.length === size) return void (yield got)
  for (let i = from; i <= all.length - (size - got.length); i++) yield* choose(all, size, i + 1, [...got, all[i]])
}

export interface Tally {
  stuck: number
  moves: number
  /** Moves of lessons that only make room for others. */
  gives: number
}

const tally = (found: Found[]): Tally =>
  found.reduce(
    (a, f) => ({ stuck: a.stuck + f.stuck.length, moves: a.moves + f.moves, gives: a.gives + f.moves - f.must.length }),
    { stuck: 0, moves: 0, gives: 0 },
  )

const less = (a: Tally, b: Tally) => a.stuck - b.stuck || a.moves - b.moves

/**
 * Solves every hour of the week. Hours don't depend on each other, so the smallest number for the
 * week is the sum of the smallest numbers for the hours.
 */
export function solveHours(board: Board, ask: Ask) {
  const floors = [...new Set(board.rooms.map(r => r.floor))].sort((a, b) => a - b)
  const wanderers = ask.people.map((p, i) => (p.stairs === 'once' ? i : -1)).filter(i => i >= 0)
  const chosen: Record<string, (number | null)[]> = {}
  ask.people.forEach(p => (chosen[p.id] = board.school.days.map(() => null)))
  const found: Found[] = []

  board.school.days.forEach((_, day) => {
    const blocks = board.blocks.filter(b => b.day === day)
    let best: { found: Found[]; tally: Tally; pick: number[] } | null = null
    // Somebody who can climb once a day may stay on any floor: try each and keep the calmest day.
    for (const pick of picks(floors, wanderers.length)) {
      const lim = limits(board, ask, who => pick[wanderers.indexOf(who)])
      const now = blocks.map(b => solveBlock(board, lim, b))
      const t = tally(now)
      if (!best || less(t, best.tally) < 0) best = { found: now, tally: t, pick }
      if (t.stuck === 0 && t.moves === 0) break
    }
    found.push(...best!.found)
    wanderers.forEach((who, i) => {
      const p = ask.people[who]
      const here = p.lessons.some(id => board.lessons[board.lessonAt.get(id)!]?.day === day)
      chosen[p.id][day] = here ? best!.pick[i] : null
    })
  })
  return { found, floors: chosen, tally: tally(found) }
}

function* picks(floors: number[], n: number, got: number[] = []): Generator<number[]> {
  if (got.length === n) return void (yield got)
  for (const f of floors) yield* picks(floors, n, [...got, f])
}

/**
 * Many plans have the smallest number of moves. This one also disturbs the fewest classes:
 * the smallest group of movers that is enough for every hour. `own` hears about the plan in any case.
 */
function fewestToTell(board: Board, found: Found[], own: Set<string>): { movers: Set<string>; proven: boolean } {
  const options: string[][][] = []
  let proven = true
  for (const f of found) {
    if (f.moves === f.must.length) continue
    const sets = new Map<string, string[]>()
    f.search.ways(
      f.must,
      f.moves,
      (_, givers) => {
        const keys = [...new Set(givers.filter(l => !f.must.includes(l)).map(l => board.key[l]))].sort()
        sets.set(keys.join('\n'), keys)
        return sets.size > 3000
      },
      { setsOnly: true },
    )
    if (f.search.ranOut || sets.size > 3000) proven = false
    options.push([...sets.values()])
  }
  options.sort((a, b) => a.length - b.length)

  let nodes = 150_000
  const enough = (movers: Set<string>, left: number): Set<string> | null => {
    if (nodes-- <= 0) return null
    const open = options.find(o => !o.some(keys => keys.every(k => movers.has(k))))
    if (!open) return movers
    for (const keys of open) {
      const more = keys.filter(k => !movers.has(k))
      if (more.length > left) continue
      const ok = enough(new Set([...movers, ...more]), left - more.length)
      if (ok) return ok
    }
    return null
  }
  for (let n = 0; n <= 60; n++) {
    const got = enough(new Set(own), n)
    if (got) return { movers: got, proven: proven && nodes > 0 }
    if (nodes <= 0) break
  }
  // Too many choices to try them all: take the class that settles the most hours, again and again.
  const movers = new Set<string>(own)
  for (;;) {
    const open = options.filter(o => !o.some(keys => keys.every(k => movers.has(k))))
    if (open.length === 0) return { movers, proven: false }
    const votes = new Map<string, number>()
    for (const o of open) for (const k of new Set(o.flat())) votes.set(k, (votes.get(k) ?? 0) + 1)
    const [best] = [...votes].filter(([k]) => !movers.has(k)).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    movers.add(best[0])
  }
}

/** The plan for a week. */
export function makePlan(school: School, ask: Ask, board = new Board(school)): Plan {
  const { found, floors } = solveHours(board, ask)
  const own = new Set(found.flatMap(f => f.must.map(l => board.key[l])))
  const { movers, proven: tellProven } = fewestToTell(board, found, own)

  const usual = new Map<number, number>()
  const hours: Hour[] = []
  const stuck: Stuck[] = []
  let proven = true
  for (const f of found) {
    for (const s of f.stuck) stuck.push({ lesson: board.lessons[s.lesson].id, why: s.why })
    proven &&= f.proven
    if (f.moves === 0) continue
    const way = easiest(board, f, movers, usual)
    for (const [l, r] of way) if (f.must.includes(l)) usual.set(r, (usual.get(r) ?? 0) + 1)
    hours.push({
      day: f.block.day,
      periods: f.block.times.map(t => t % school.periods),
      moves: way.map(([l, r]) => move(board, l, r, f.must.includes(l))),
      must: f.must.map(l => board.lessons[l].id),
      gives: f.moves - f.must.length,
      proven: f.proven,
    })
  }
  const moves = hours.flatMap(h => h.moves)
  const tell = [...new Set(moves.filter(m => !m.must).map(m => board.key[board.lessonAt.get(m.lesson)!]))].filter(k => !own.has(k)).sort(byName)
  return { hours, moves, stuck, tell, proven, tellProven, floors }
}

export const byName = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true })

const move = (board: Board, l: number, r: number, must: boolean): Move => ({
  lesson: board.lessons[l].id,
  from: board.lessons[l].room!,
  to: board.rooms[r].id,
  must,
})

/**
 * Among the smallest plans for an hour, the one that is easiest to follow: the same rooms as on other
 * days, clean swaps (they take ours, we take theirs), short ways, and special rooms left in peace.
 */
function easiest(board: Board, f: Found, movers: Set<string>, usual: Map<number, number>): Way {
  let best: Way | null = null
  let bestCost = Infinity
  let seen = 0
  const { rooms, home } = board
  const cost = (way: Way) => {
    const left = new Set(way.filter(([l]) => f.must.includes(l)).map(([l]) => home[l]))
    let c = 0
    for (const [l, r] of way) {
      if (f.must.includes(l)) c += 60 / (1 + (usual.get(r) ?? 0))
      else c += (left.has(r) ? 0 : 25) + Math.abs(rooms[r].floor - rooms[home[l]].floor) * 4
      if (rooms[r].kind !== '' && rooms[r].kind !== board.lessons[l].needs) c += 30
      c += r / 1000
    }
    return c
  }
  const look = (way: Way) => {
    const c = cost(way)
    if (c < bestCost) {
      bestCost = c
      best = way.map(([l, r]) => [l, r])
    }
    return ++seen > 6000
  }
  f.search.ways(f.must, f.moves, look, { movers })
  // The group of movers came from the same search, so a way always exists; this is for a cut-off search.
  if (!best) f.search.ways(f.must, f.moves, look)
  return best!
}
