import type { Room, School } from '../core/types.ts'

export type Point = [x: number, y: number, z: number]

/** Where a room stands in the model. The corridor runs along x; rooms are on both sides of it. */
export interface Place {
  room: Room
  /** Middle of the room's floor. */
  x: number
  z: number
  y: number
  w: number
  d: number
  /** 1: the row nearer to the viewer, -1: the far row. */
  side: 1 | -1
}

export interface Layout {
  places: Map<string, Place>
  floors: { floor: number; y: number }[]
  /** Length of the building without the staircase. */
  length: number
  depth: number
  /** Where the staircase meets the corridor. */
  stairX: number
}

export const ROOM_DEPTH = 2.5
export const CORRIDOR = 1.7
/** The floors hang apart, so that all of them can be seen at once. */
export const GAP = 6
export const STAIR = 3
/** Depth of the open hall at the foot of the stairs. */
export const HALL = 4.1

const weight = (r: Room) => (r.kind === 'gym' ? 2.1 : r.seats !== undefined && r.seats <= 18 ? 0.68 : 1)

export function layout(school: School): Layout {
  const levels = [...new Set(school.rooms.map(r => r.floor))].sort((a, b) => a - b)
  const sides = levels.map(f => {
    const rows: Room[][] = [[], []]
    const sum = [0, 0]
    // Odd on one side of the corridor, even on the other, as long as both sides stay about equal.
    for (const r of school.rooms.filter(x => x.floor === f).sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }))) {
      const to = sum[0] <= sum[1] ? 0 : 1
      rows[to].push(r)
      sum[to] += weight(r)
    }
    return rows
  })
  const length = Math.max(7, ...sides.flat().map(row => row.reduce((n, r) => n + weight(r), 0) * 2.75))
  const depth = ROOM_DEPTH * 2 + CORRIDOR
  const places = new Map<string, Place>()
  levels.forEach((_, i) => {
    sides[i].forEach((row, s) => {
      const total = row.reduce((n, r) => n + weight(r), 0)
      let x = -length / 2
      for (const room of row) {
        const w = (weight(room) / total) * length
        const side = s === 0 ? -1 : 1
        places.set(room.id, { room, x: x + w / 2, z: side * (CORRIDOR / 2 + ROOM_DEPTH / 2), y: i * GAP, w, d: ROOM_DEPTH, side })
        x += w
      }
    })
  })
  return { places, floors: levels.map((floor, i) => ({ floor, y: i * GAP })), length, depth, stairX: -length / 2 }
}

/** The spot at the foot of the stairs where somebody stays behind. */
export const foot = (l: Layout): Point => [l.stairX - 1.15, 0, 1.95]
/** The street door, with a ramp. It is at the other end of the corridor. */
export const door = (l: Layout): Point => [l.length / 2 + 2.6, -0.42, 0]

/** The n-th place to stand in a room, desks in rows. */
export function seat(p: Place, n: number): Point {
  const cols = Math.max(2, Math.round(p.w / 0.62) - 1)
  const col = n % cols
  const row = Math.floor(n / cols) % 3
  return [p.x + ((col + 0.5) / cols - 0.5) * (p.w - 0.7), p.y, p.z + (row - 1) * 0.68 + 0.2]
}

/** From one place to another: out of the door, along the corridor, up or down the stairs, and in. */
export function way(l: Layout, from: Point, to: Point, lane: number): Point[] {
  const level = (y: number) => Math.max(0, Math.round(y / GAP))
  const a = level(from[1])
  const b = level(to[1])
  const inCorridor = (p: Point) => Math.abs(p[2]) < CORRIDOR / 2
  const z = lane * (CORRIDOR / 2 - 0.3)
  const doorOf = (p: Point): Point[] => {
    if (p[0] < l.stairX) return [[l.stairX - 0.12, p[1], 1.5], [l.stairX + 0.3, p[1], 0.5]]
    if (inCorridor(p)) return []
    const edge = (Math.sign(p[2]) * CORRIDOR) / 2
    return [[p[0], p[1], edge + Math.sign(p[2]) * 0.25], [p[0], p[1], z]]
  }
  const path: Point[] = [from, ...doorOf(from)]
  if (from[1] < 0) path.push([l.length / 2 + 0.3, 0, z])
  if (a !== b) {
    const dir = b > a ? 1 : -1
    for (let f = a; f !== b; f += dir) path.push(...flight(l, f, dir, lane))
  }
  if (to[1] < 0) path.push([l.length / 2 + 0.3, 0, z])
  path.push(...doorOf(to).reverse(), to)
  return path
}

/** Two short flights with a landing between them, from floor f to the next one up or down. */
function flight(l: Layout, f: number, dir: 1 | -1, lane: number): Point[] {
  const low = dir > 0 ? f : f - 1
  const y = low * GAP
  const wide = lane * 0.24
  const up: Point[] = [
    [l.stairX + 0.1, y, 0.62 + wide],
    [l.stairX - 0.25, y, 0.62 + wide],
    [l.stairX - STAIR + 0.55, y + GAP / 2, 0.62 + wide],
    [l.stairX - STAIR + 0.3, y + GAP / 2, 0],
    [l.stairX - STAIR + 0.55, y + GAP / 2, -0.62 + wide],
    [l.stairX - 0.25, y + GAP, -0.62 + wide],
    [l.stairX + 0.1, y + GAP, -0.62 + wide],
  ]
  return dir > 0 ? up : up.reverse()
}

export function length(path: Point[]): number {
  let n = 0
  for (let i = 1; i < path.length; i++) n += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1], path[i][2] - path[i - 1][2])
  return n
}

/** The point after walking `far` along the path. */
export function along(path: Point[], far: number, out: Point): Point {
  for (let i = 1; i < path.length; i++) {
    const [ax, ay, az] = path[i - 1]
    const [bx, by, bz] = path[i]
    const n = Math.hypot(bx - ax, by - ay, bz - az)
    if (far <= n || i === path.length - 1) {
      const t = n === 0 ? 1 : Math.min(1, far / n)
      out[0] = ax + (bx - ax) * t
      out[1] = ay + (by - ay) * t
      out[2] = az + (bz - az) * t
      return out
    }
    far -= n
  }
  return out
}
