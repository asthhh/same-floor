import { Board } from './board.ts'
import { solveHours } from './week.ts'
import type { Person, School } from './types.ts'

export interface Ready {
  id: string
  /** Lessons in a week that are up the stairs now. */
  up: number
  /** Of these, lessons that can't come down: the only rooms that will do are upstairs. */
  stuck: number
  /** Lessons of other classes that would have to change rooms. */
  gives: number
  /** Lessons that come down without disturbing anybody. */
  free: number
  /** The rooms that hold the stuck lessons. */
  stuckIn: string[]
  proven: boolean
}

/** What a week without stairs would cost for each of these people, one at a time. */
export function ready(school: School, people: Person[], board = new Board(school)): Ready[] {
  const at = new Map(school.rooms.map(r => [r.id, r]))
  return people.map(p => {
    const mine = p.lessons.map(id => board.lessons[board.lessonAt.get(id)!]).filter(l => l?.room != null)
    const up = mine.filter(l => !at.get(l.room!)!.stepFree).length
    const { found, tally } = solveHours(board, { people: [p] })
    return {
      id: p.id,
      up,
      stuck: tally.stuck,
      gives: tally.gives,
      free: found.reduce((n, f) => n + (f.moves === f.must.length ? f.must.length : 0), 0),
      stuckIn: [...new Set(found.flatMap(f => f.stuck.map(s => board.lessons[s.lesson].room!)))],
      proven: found.every(f => f.proven),
    }
  })
}
