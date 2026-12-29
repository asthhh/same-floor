import type { Ask, Lesson, Person, School } from '../core/types.ts'
import { byName } from '../core/week.ts'

export interface Who {
  kind: 'class' | 'teacher'
  id: string
  /** Which half, when the class splits. '' when it never does. */
  part: string
}

/** What the person at the screen has asked for. */
export interface Wishes {
  who: Who
  stairs: Person['stairs']
  pinned: string[]
  spared: string[]
  closed: string[]
  /** Lessons that can do without their special room. */
  loose: string[]
}

export const classesOf = (s: School) => [...new Set(s.lessons.flatMap(l => l.classes))].sort(byName)
export const teachersOf = (s: School) => [...new Set(s.lessons.flatMap(l => l.teachers))].sort(byName)
export const partsOf = (s: School, cls: string) => [...new Set(s.lessons.filter(l => l.classes.includes(cls) && l.part).map(l => l.part!))].sort(byName)

/** The lessons somebody has to be in. In a split lesson, only the half they belong to. */
export function lessonsOf(s: School, who: Who): Lesson[] {
  if (who.kind === 'teacher') return s.lessons.filter(l => l.teachers.includes(who.id))
  const mine = s.lessons.filter(l => l.classes.includes(who.id))
  const at = Math.max(0, partsOf(s, who.id).indexOf(who.part))
  const split = new Map<string, Lesson[]>()
  for (const l of mine) if (l.part) split.set(`${l.day} ${l.period}`, [...(split.get(`${l.day} ${l.period}`) ?? []), l])
  return mine.filter(l => {
    if (!l.part) return true
    const halves = split.get(`${l.day} ${l.period}`)!
    const named = halves.find(h => h.part === who.part)
    return l === (named ?? halves[at % halves.length])
  })
}

/** The school with the lessons that were allowed to do without their lab. */
export const loosened = (s: School, loose: string[]): School =>
  loose.length ? { ...s, lessons: s.lessons.map(l => (loose.includes(l.id) ? { ...l, needs: '' } : l)) } : s

export const askOf = (s: School, w: Wishes): Ask => ({
  people: [{ id: 'me', stairs: w.stairs, lessons: lessonsOf(s, w.who).map(l => l.id) }],
  pinned: w.pinned,
  spared: w.spared,
  closed: w.closed,
})

/** Everybody, for the question "what if it happened in another class?" */
export const everyClass = (s: School): Person[] =>
  classesOf(s).map(id => ({ id, stairs: 'never' as const, lessons: lessonsOf(s, { kind: 'class', id, part: partsOf(s, id)[0] ?? '' }).map(l => l.id) }))

export const newWishes = (who: Who): Wishes => ({ who, stairs: 'never', pinned: [], spared: [], closed: [], loose: [] })
