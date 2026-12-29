import { limits, type Board } from './board.ts'
import type { Ask, Hour, Plan } from './types.ts'

export interface Taken {
  room: string
  /** The lesson that is in this room at that hour, or null when it is empty. */
  by: string | null
  /** Empty rooms where that lesson could go. */
  couldGo: string[]
  /** Somebody asked not to touch it. */
  frozen: boolean
}

/**
 * Why an hour can't do with fewer changes: every room that would suit the lesson, who is in it,
 * and whether they have somewhere to go. Small enough to check by hand.
 */
export function why(board: Board, ask: Ask, plan: Plan, hour: Hour): { lesson: string; rooms: Taken[] }[] {
  const lim = limits(board, ask, (person, day) => plan.floors[ask.people[person].id]?.[day] ?? 0)
  const gone = new Set(hour.must)
  const here = board.lessons.map((_, i) => i).filter(i => board.home[i] >= 0 && board.lessons[i].day === hour.day && !gone.has(board.lessons[i].id))
  const inRoom = (r: number, times: number[]) => here.filter(o => board.home[o] === r && board.times[o].some(t => times.includes(t)))
  return hour.must.map(id => {
    const l = board.lessonAt.get(id)!
    return {
      lesson: id,
      rooms: lim.may[l].map(r => {
        const [by] = inRoom(r, board.times[l])
        if (by === undefined) return { room: board.rooms[r].id, by: null, couldGo: [], frozen: false }
        const couldGo = lim.may[by].filter(x => x !== r && inRoom(x, board.times[by]).length === 0).map(x => board.rooms[x].id)
        return { room: board.rooms[r].id, by: board.lessons[by].id, couldGo, frozen: lim.frozen[by] === 1 }
      }),
    }
  })
}
