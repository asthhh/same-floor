import type { Lesson, Plan, School } from './types.ts'

export interface Step {
  lesson: Lesson
  room: string | null
  floor: number | null
}

/** Lessons of a day in order, each with the room it is really in (the plan's, when there is one). */
export function dayOf(school: School, ids: Iterable<string>, day: number, plan?: Plan | null): Step[] {
  const moved = new Map(plan?.moves.map(m => [m.lesson, m.to]))
  const floor = new Map(school.rooms.map(r => [r.id, r.floor]))
  const mine = new Set(ids)
  return school.lessons
    .filter(l => l.day === day && mine.has(l.id))
    .sort((a, b) => a.period - b.period)
    .map(lesson => {
      const room = moved.get(lesson.id) ?? lesson.room
      return { lesson, room, floor: room === null ? null : (floor.get(room) ?? null) }
    })
}

/** Flights climbed in a week, from the street door in the morning to the street door after school. Only the way up counts. */
export function flights(school: School, ids: Iterable<string>, plan?: Plan | null): number {
  const mine = [...ids]
  let up = 0
  school.days.forEach((_, d) => {
    let at = 0
    for (const s of dayOf(school, mine, d, plan)) {
      if (s.floor === null) continue
      up += Math.max(0, s.floor - at)
      at = s.floor
    }
  })
  return up
}
