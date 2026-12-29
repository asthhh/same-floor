import type { Block, Board, Limits } from './board.ts'

/** One way to rearrange an hour: pairs of lesson and new room. */
export type Way = [lesson: number, room: number][]

export interface Fewest {
  /** Lessons that change rooms, the ones that had to included. */
  moves: number
  proven: boolean
}

const NODES = 400_000
/** Once the search has run out of its allowance, longer chains than this are not tried. */
const DEEPEST = 6

/**
 * The search behind the whole program.
 *
 * Put a lesson that has to move into a room it may use. If somebody is in there, they have to move
 * too, and so on, until nobody is left without a room. `search` allows exactly so many moves and
 * finds every way to finish within them. Trying 1 move, then 2, then 3 gives the smallest number,
 * and the failed tries are the proof that nothing smaller works.
 */
export class Search {
  private readonly at: Int32Array
  private readonly moved: Uint8Array
  private readonly inRoom = new Map<number, number[]>()
  private readonly rooms: number
  private left = 0
  /** Set when the search ran out of its allowance: the answer is then good, but not proven. */
  ranOut = false
  /** Set when something was skipped only because it needed more moves than allowed. */
  private wantedMore = false

  private readonly board: Board
  private readonly lim: Limits
  private readonly block: Block

  constructor(board: Board, lim: Limits, block: Block) {
    this.board = board
    this.lim = lim
    this.block = block
    this.at = board.home.slice()
    this.moved = new Uint8Array(board.lessons.length)
    this.rooms = board.rooms.length
    for (const l of block.lessons) this.enter(l, board.home[l])
  }

  private enter(l: number, r: number) {
    this.at[l] = r
    for (const t of this.board.times[l]) {
      const cell = t * this.rooms + r
      const there = this.inRoom.get(cell)
      if (there) there.push(l)
      else this.inRoom.set(cell, [l])
    }
  }

  private leave(l: number) {
    const r = this.at[l]
    for (const t of this.board.times[l]) {
      const there = this.inRoom.get(t * this.rooms + r)!
      there.splice(there.indexOf(l), 1)
    }
    this.at[l] = -1
  }

  /** Who is in room `r` while lesson `l` would need it. */
  whoIsIn(r: number, l: number): number[] {
    const out: number[] = []
    for (const t of this.board.times[l]) {
      for (const o of this.inRoom.get(t * this.rooms + r) ?? []) if (o !== l && !out.includes(o)) out.push(o)
    }
    return out
  }

  /** Lessons that can't stay where they are. */
  misplaced(): number[] {
    return this.block.lessons.filter(l => !this.lim.may[l].includes(this.board.home[l]))
  }

  /**
   * Every way to seat the lessons `must` with exactly `moves` moves.
   * `movers` limits who may be asked to give up a room. `found` returns true to stop.
   * With `setsOnly` the last step is checked but not spelled out: enough to know who has to move.
   */
  ways(must: number[], moves: number, found: (way: Way, givers: number[]) => boolean | void, opt: { movers?: Set<string>; setsOnly?: boolean } = {}) {
    this.left = NODES
    this.ranOut = false
    this.wantedMore = false
    for (const l of must) this.leave(l)
    const way: Way = []
    const givers: number[] = []
    const { may, frozen } = this.lim

    const step = (waiting: number[], budget: number): boolean => {
      if (waiting.length === 0) return budget === 0 && found(way, givers) === true
      if (waiting.length > budget) {
        this.wantedMore = true
        return false
      }
      if (this.left-- <= 0) {
        this.ranOut = true
        return true
      }
      const spare = budget - waiting.length
      if (spare === 0 && opt.setsOnly) {
        if (this.canSeat(waiting)) return found(way, givers) === true
        this.wantedMore = true
        return false
      }

      // The lesson with the fewest empty rooms goes first: it fails soonest.
      let pick = 0
      let best = Infinity
      for (let i = 0; i < waiting.length; i++) {
        let free = 0
        for (const r of may[waiting[i]]) if (this.isFree(r, waiting[i])) free++
        if (free < best) {
          best = free
          pick = i
        }
      }
      if (spare === 0 && best === 0) return false
      const l = waiting[pick]
      const rest = waiting.filter((_, i) => i !== pick)

      for (const r of may[l]) {
        if (r === this.board.home[l] && !this.isFree(r, l)) continue
        const there = this.whoIsIn(r, l)
        if (there.length > spare) {
          this.wantedMore = true
          continue
        }
        if (there.some(o => this.moved[o] || frozen[o] || (opt.movers && !this.lim.theirs[o] && !opt.movers.has(this.board.key[o])))) continue
        for (const o of there) this.leave(o)
        this.enter(l, r)
        this.moved[l] = 1
        way.push([l, r])
        givers.push(...there)
        const stop = step(rest.concat(there), budget - 1)
        givers.length -= there.length
        way.pop()
        this.moved[l] = 0
        this.leave(l)
        for (const o of there) this.enter(o, this.board.home[o])
        if (stop) return true
      }
      return false
    }

    step(must, moves)
    for (const l of must) this.enter(l, this.board.home[l])
  }

  private isFree(r: number, l: number): boolean {
    for (const t of this.board.times[l]) if (this.inRoom.get(t * this.rooms + r)?.length) return false
    return true
  }

  /** Can everybody who waits have an empty room of their own? (Matching by augmenting paths.) */
  private canSeat(waiting: number[]): boolean {
    if (waiting.length === 1) return this.lim.may[waiting[0]].some(r => this.isFree(r, waiting[0]))
    if (waiting.some(l => this.board.times[l].length > 1)) return this.canSeatSlowly(waiting)
    const taken = new Map<number, number>()
    const seat = (l: number, tried: Set<number>): boolean => {
      for (const r of this.lim.may[l]) {
        // Two lessons at different times may share a room, so the key holds the time as well.
        const cell = this.board.times[l][0] * this.rooms + r
        if (tried.has(cell) || !this.isFree(r, l)) continue
        tried.add(cell)
        const other = taken.get(cell)
        if (other === undefined || seat(other, tried)) {
          taken.set(cell, l)
          return true
        }
      }
      return false
    }
    return waiting.every(l => seat(l, new Set()))
  }

  private canSeatSlowly(waiting: number[]): boolean {
    const [l, ...rest] = waiting
    for (const r of this.lim.may[l]) {
      if (!this.isFree(r, l)) continue
      this.enter(l, r)
      const ok = rest.length === 0 || this.canSeat(rest)
      this.leave(l)
      if (ok) return true
    }
    return false
  }

  /** Can the lessons of this hour be seated at all, however many of them move? */
  possible(must: number[]): boolean {
    const { may, frozen } = this.lim
    for (const t of this.block.times) {
      const here = this.block.lessons.filter(l => this.board.times[l].includes(t))
      const taken = new Map<number, number>()
      const busy = new Set<number>()
      const loose: number[] = []
      for (const l of here) {
        const stays = frozen[l] || !may[l].includes(this.board.home[l])
        if (stays && !must.includes(l)) busy.add(this.board.home[l])
        else loose.push(l)
      }
      const shared = this.sharing(here)
      const seat = (l: number, tried: Set<number>): boolean => {
        for (const r of may[l]) {
          if (tried.has(r) || (busy.has(r) && !shared.has(l))) continue
          tried.add(r)
          const other = taken.get(r)
          if (other === undefined || seat(other, tried)) {
            taken.set(r, l)
            return true
          }
        }
        return false
      }
      for (const l of loose) if (must.includes(l) && !seat(l, new Set())) return false
      for (const l of loose) if (!must.includes(l) && !shared.has(l) && !seat(l, new Set())) return false
    }
    return true
  }

  /** Lessons that were in one room together from the start, like two classes in a gym. */
  private sharing(here: number[]): Set<number> {
    const first = new Map<number, number>()
    const out = new Set<number>()
    for (const l of here) {
      const r = this.board.home[l]
      if (first.has(r)) out.add(l).add(first.get(r)!)
      else first.set(r, l)
    }
    return out
  }

  /**
   * The smallest number of moves that seats `must`.
   * 'never': no number of moves is enough. 'not found': gave up before knowing.
   */
  fewest(must: number[]): Fewest | 'never' | 'not found' {
    if (must.length === 0) return { moves: 0, proven: true }
    if (!this.possible(must)) return 'never'
    let proven = true
    for (let k = must.length; k <= this.block.lessons.length; k++) {
      let ok = false
      this.ways(must, k, () => (ok = true), { setsOnly: true })
      if (ok) return { moves: k, proven }
      if (this.ranOut) proven = false
      else if (!this.wantedMore) return 'never'
      if (!proven && k >= must.length + DEEPEST) break
    }
    if (proven) return 'never'
    return 'not found'
  }
}
