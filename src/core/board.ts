import type { Ask, Lesson, Room, School } from './types.ts'

/** Periods that must be planned together, with the lessons in them. */
export interface Block {
  day: number
  times: number[]
  lessons: number[]
}

/**
 * The timetable in numbers, so that the search can run quickly.
 * A time is day × periods + period. Lessons and rooms are their places in the school's lists.
 */
export class Board {
  readonly school: School
  readonly rooms: Room[]
  readonly lessons: Lesson[]
  readonly roomAt = new Map<string, number>()
  readonly lessonAt = new Map<string, number>()
  /** Where each lesson is in the timetable, -1 without a room. */
  readonly home: Int32Array
  readonly times: number[][]
  /** Rooms where each lesson can be held, stairs aside. */
  readonly fits: number[][]
  /** Who hears about it when the lesson moves: its classes, or its teacher when no class is named. */
  readonly key: string[]
  readonly blocks: Block[]

  constructor(school: School) {
    this.school = school
    this.rooms = school.rooms
    this.lessons = school.lessons
    school.rooms.forEach((r, i) => this.roomAt.set(r.id, i))
    school.lessons.forEach((l, i) => this.lessonAt.set(l.id, i))
    const P = school.periods
    this.home = Int32Array.from(school.lessons, l => (l.room === null ? -1 : (this.roomAt.get(l.room) ?? -1)))
    this.times = school.lessons.map(l => Array.from({ length: l.span }, (_, i) => l.day * P + l.period + i))
    this.key = school.lessons.map(l => l.classes.join(' + ') || l.teachers.join(' + ') || l.subject)
    this.fits = school.lessons.map((l, i) => this.roomsFor(l, this.home[i]))
    this.blocks = this.split()
  }

  private roomsFor(l: Lesson, home: number): number[] {
    if (home < 0) return []
    const out: number[] = []
    const only = l.onlyIn && new Set(l.onlyIn)
    this.rooms.forEach((r, i) => {
      if (i === home) return void out.push(i)
      if (only) return void (only.has(r.id) && out.push(i))
      if (l.needs ? r.kind !== l.needs : r.kind !== '' && !r.lend) return
      if (l.size !== undefined && r.seats !== undefined && r.seats < l.size) return
      out.push(i)
    })
    return out
  }

  /** A double lesson ties its periods together; everything else stands alone. */
  private split(): Block[] {
    const { days, periods: P } = this.school
    const root = Array.from({ length: days.length * P }, (_, i) => i)
    const find = (x: number): number => (root[x] === x ? x : (root[x] = find(root[x])))
    this.times.forEach((ts, l) => {
      if (this.home[l] >= 0) for (const t of ts) root[find(t)] = find(ts[0])
    })
    const byRoot = new Map<number, Block>()
    for (let t = 0; t < root.length; t++) {
      const r = find(t)
      const b = byRoot.get(r)
      if (b) b.times.push(t)
      else byRoot.set(r, { day: Math.floor(t / P), times: [t], lessons: [] })
    }
    this.times.forEach((ts, l) => {
      if (this.home[l] >= 0) byRoot.get(find(ts[0]))!.lessons.push(l)
    })
    return [...byRoot.values()].filter(b => b.lessons.length > 0)
  }
}

/** Which rooms each lesson may use once the request is taken into account, and which lessons may not move. */
export interface Limits {
  may: number[][]
  frozen: Uint8Array
  /** Lessons of the people who can't take the stairs. */
  theirs: Uint8Array
}

/** `floorOf(person, day)`: the floor a 'once' person stays on that day. */
export function limits(board: Board, ask: Ask, floorOf: (person: number, day: number) => number): Limits {
  const { rooms, lessons, fits } = board
  const closed = new Set(ask.closed)
  const spared = new Set(ask.spared)
  const pinned = new Set(ask.pinned)
  const may = closed.size ? fits.map(f => f.filter(r => !closed.has(rooms[r].id))) : fits.slice()
  const frozen = new Uint8Array(lessons.length)
  const theirs = new Uint8Array(lessons.length)
  ask.people.forEach((p, who) => {
    for (const id of p.lessons) {
      const l = board.lessonAt.get(id)
      if (l === undefined || board.home[l] < 0) continue
      theirs[l] = 1
      const floor = p.stairs === 'once' ? floorOf(who, lessons[l].day) : 0
      may[l] = may[l].filter(r => (p.stairs === 'once' ? rooms[r].floor === floor : rooms[r].stepFree))
    }
  })
  lessons.forEach((l, i) => {
    if (pinned.has(l.id)) frozen[i] = 1
    else if (!theirs[i] && l.classes.some(c => spared.has(c))) frozen[i] = 1
  })
  return { may, frozen, theirs }
}
