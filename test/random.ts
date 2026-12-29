import type { Ask, Lesson, Room, School } from '../src/core/types.ts'

/** The same numbers every time, so a failure can be repeated. */
export function dice(seed: number) {
  let a = seed >>> 0
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return { next, int: (n: number) => Math.floor(next() * n), chance: (p: number) => next() < p }
}

export interface Shape {
  rooms: number
  floors: number
  days: number
  periods: number
  /** How full the building is, 0 to 1. */
  full: number
  doubles: number
}

/** A small random school: rooms with kinds and seats, lessons with sizes, some of them double. */
export function randomSchool(seed: number, shape: Shape): { school: School; ask: Ask } {
  const d = dice(seed)
  const kinds = ['', '', '', '', 'lab', 'gym']
  const rooms: Room[] = Array.from({ length: shape.rooms }, (_, i) => {
    const floor = Math.floor((i * shape.floors) / shape.rooms)
    const kind = kinds[d.int(kinds.length)]
    return { id: `${floor}${String(i).padStart(2, '0')}`, floor, kind, seats: [18, 26, 32][d.int(3)], stepFree: floor === 0 && !d.chance(0.1), lend: kind === 'lab' }
  })
  const lessons: Lesson[] = []
  const busy = new Set<string>()
  for (let day = 0; day < shape.days; day++) {
    for (let period = 0; period < shape.periods; period++) {
      rooms.forEach((r, i) => {
        if (busy.has(`${day} ${period} ${i}`) || !d.chance(shape.full)) return
        const span = period + 1 < shape.periods && d.chance(shape.doubles) ? 2 : 1
        for (let k = 0; k < span; k++) busy.add(`${day} ${period + k} ${i}`)
        lessons.push({
          id: `L${lessons.length}`,
          day,
          period,
          span,
          classes: [`C${d.int(shape.rooms + 2)}`],
          subject: 's',
          teachers: [],
          room: r.id,
          needs: r.kind && (r.kind === 'gym' || d.chance(0.6)) ? r.kind : '',
          size: Math.min(r.seats!, 12 + d.int(20)),
        })
      })
    }
  }
  const school: School = { name: 'random', days: Array.from({ length: shape.days }, (_, i) => `d${i}`), periods: shape.periods, rooms, lessons }
  const cls = `C${d.int(shape.rooms + 2)}`
  const two = d.chance(0.3) ? `C${d.int(shape.rooms + 2)}` : null
  const ask: Ask = {
    people: [cls, ...(two && two !== cls ? [two] : [])].map(c => ({ id: c, stairs: 'never' as const, lessons: lessons.filter(l => l.classes[0] === c).map(l => l.id) })),
    pinned: lessons.filter(() => d.chance(0.05)).map(l => l.id),
    spared: d.chance(0.3) ? [`C${d.int(shape.rooms)}`] : [],
    closed: d.chance(0.15) ? [rooms[d.int(rooms.length)].id] : [],
  }
  return { school, ask }
}
