/** A school as the program sees it: rooms on floors, and lessons that happen in them. */

export interface Room {
  /** What is written on the door. */
  id: string
  /** 0 is the floor you enter from the street. */
  floor: number
  /** '' for an ordinary room, otherwise what makes it special: 'chemistry lab', 'gym'. */
  kind: string
  seats?: number
  /** Can be reached from the street without a single step. */
  stepFree: boolean
  /** A special room that may host an ordinary lesson as well. A gym usually may not. */
  lend: boolean
}

export interface Lesson {
  id: string
  day: number
  /** Counted from 0. */
  period: number
  /** How many periods in a row it takes. */
  span: number
  classes: string[]
  /** 'group 1' when a class splits in two. */
  part?: string
  subject: string
  teachers: string[]
  /** null for a lesson without a room (outdoors, a trip). */
  room: string | null
  /** '' or the kind of room the lesson can't do without. */
  needs: string
  size?: number
  /** Rooms that will do, when the school lists them one by one. */
  onlyIn?: string[]
}

export interface School {
  name: string
  days: string[]
  /** Lessons in a day at most. */
  periods: number
  rooms: Room[]
  lessons: Lesson[]
}

/** Someone who can't take the stairs, described only by where they have to be. */
export interface Person {
  id: string
  lessons: string[]
  /** 'never': not one step. 'once': up in the morning and down after school, one floor all day. */
  stairs: 'never' | 'once'
}

export interface Ask {
  people: Person[]
  /** Lessons that stay where they are. */
  pinned?: string[]
  /** Classes that have done enough and should not be moved. */
  spared?: string[]
  /** Rooms out of use: a burst pipe, no heating. */
  closed?: string[]
}

export interface Move {
  lesson: string
  from: string
  to: string
  /** true: the lesson had to move. false: it gives up its room for the others. */
  must: boolean
}

/** Periods of one day that have to be planned together (one period, or two joined by a double lesson). */
export interface Hour {
  day: number
  periods: number[]
  moves: Move[]
  /** Lessons that had to move. */
  must: string[]
  /** Lessons that move only to make room. */
  gives: number
  /** Every smaller number was tried and does not work. */
  proven: boolean
}

export interface Stuck {
  lesson: string
  /**
   * 'none': no reachable room of this kind exists.
   * 'full': there are such rooms, but no arrangement frees one.
   * 'pinned': somebody decided that this lesson stays where it is.
   */
  why: 'none' | 'full' | 'pinned'
}

export interface Plan {
  hours: Hour[]
  moves: Move[]
  stuck: Stuck[]
  /** Other classes that hear about a change. */
  tell: string[]
  /** No plan with fewer room changes exists. */
  proven: boolean
  /** Among those, no plan disturbs fewer classes. */
  tellProven: boolean
  /** For 'once': the floor each person stays on, per day. */
  floors: Record<string, (number | null)[]>
}
