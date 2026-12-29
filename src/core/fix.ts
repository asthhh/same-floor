import { ready } from './ready.ts'
import type { Person, School } from './types.ts'

export interface Score {
  /** People who get a week without stairs. */
  clear: number
  /** Lessons a week, over everybody, that can't come down. */
  stuck: number
  /** Lessons a week of other classes that have to move, over everybody. */
  gives: number
}

export type Fix = Score & ({ kind: 'trade'; up: string; down: string } | { kind: 'floor'; floor: number })

const score = (school: School, people: Person[]): Score => {
  const all = ready(school, people)
  return { clear: all.filter(r => r.stuck === 0).length, stuck: all.reduce((n, r) => n + r.stuck, 0), gives: all.reduce((n, r) => n + r.gives, 0) }
}

/**
 * What to do first when there is money or a summer for one change: make a floor reachable, or let a
 * special room and an ordinary one trade places. Each change is tried on everybody and the best come first.
 */
export function whatToFix(school: School, people: Person[]): { now: Score; fixes: Fix[] } {
  const now = score(school, people)
  const fixes: Fix[] = []

  const floors = [...new Set(school.rooms.map(r => r.floor))].filter(f => school.rooms.some(r => r.floor === f && !r.stepFree))
  for (const floor of floors) {
    const rooms = school.rooms.map(r => (r.floor === floor ? { ...r, stepFree: true } : r))
    fixes.push({ kind: 'floor', floor, ...score({ ...school, rooms }, people) })
  }

  const stuckIn = new Set(ready(school, people).flatMap(r => r.stuckIn))
  for (const up of school.rooms.filter(r => stuckIn.has(r.id) && r.kind)) {
    let best: Fix | null = null
    for (const down of school.rooms.filter(r => r.stepFree && r.kind === '' && (r.seats ?? 99) >= (up.seats ?? 0))) {
      // Trading places is the same as each room keeping its lessons and taking the other's place in the building.
      const rooms = school.rooms.map(r =>
        r.id === up.id ? { ...r, floor: down.floor, stepFree: true } : r.id === down.id ? { ...r, floor: up.floor, stepFree: false } : r,
      )
      const s = score({ ...school, rooms }, people)
      if (!best || s.stuck < best.stuck || (s.stuck === best.stuck && s.gives < best.gives)) best = { kind: 'trade', up: up.id, down: down.id, ...s }
    }
    if (best) fixes.push(best)
  }
  return { now, fixes: fixes.sort((a, b) => a.stuck - b.stuck || (a.kind === 'trade' ? 0 : 1) - (b.kind === 'trade' ? 0 : 1) || a.gives - b.gives) }
}
