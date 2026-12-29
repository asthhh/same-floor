import { createContext, use, useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { flights } from '../core/stairs.ts'
import type { Plan, Room, School } from '../core/types.ts'
import type { Taken } from '../core/why.ts'
import sample from '../data/sample.json'
import { work } from './ask.ts'
import { load, save } from './keep.ts'
import { askOf, classesOf, lessonsOf, loosened, newWishes, partsOf, teachersOf, type Who, type Wishes } from './who.ts'

export const SAMPLE = sample as School

export interface Moment {
  day: number
  period: number
}

interface State {
  own: School | null
  wishes: Wishes
  /** The plan is wanted, not just the building as it is. */
  shown: boolean
}

type Act =
  | { do: 'who'; who: Who }
  | { do: 'stairs'; stairs: Wishes['stairs'] }
  | { do: 'add' | 'drop'; list: 'pinned' | 'spared' | 'closed' | 'loose'; id: string }
  | { do: 'show'; on: boolean }
  | { do: 'open'; school: School | null }
  | { do: 'all'; state: State }

/** The class with the most to gain is a good one to start with. */
const firstWho = (s: School): Who => {
  if (s === SAMPLE) return { kind: 'class', id: '9B', part: '1' }
  const reach = new Map(s.rooms.map(r => [r.id, r.stepFree]))
  const most = (all: string[], who: 'classes' | 'teachers') => {
    const up = new Map(all.map(id => [id, s.lessons.filter(l => l[who].includes(id) && l.room && !reach.get(l.room)).length]))
    return all.sort((a, b) => up.get(b)! - up.get(a)!)[0]
  }
  const id = most(classesOf(s), 'classes')
  return id ? { kind: 'class', id, part: partsOf(s, id)[0] ?? '' } : { kind: 'teacher', id: most(teachersOf(s), 'teachers') ?? '', part: '' }
}

const fresh = (own: School | null): State => ({ own, wishes: newWishes(firstWho(own ?? SAMPLE)), shown: false })

function next(s: State, a: Act): State {
  switch (a.do) {
    case 'who':
      return { ...s, wishes: { ...s.wishes, who: a.who, pinned: [], spared: [], loose: [] }, shown: false }
    case 'stairs':
      return { ...s, wishes: { ...s.wishes, stairs: a.stairs } }
    case 'add':
      return { ...s, wishes: { ...s.wishes, [a.list]: [...new Set([...s.wishes[a.list], a.id])] } }
    case 'drop':
      return { ...s, wishes: { ...s.wishes, [a.list]: s.wishes[a.list].filter(x => x !== a.id) } }
    case 'show':
      return { ...s, shown: a.on }
    case 'open':
      return fresh(a.school)
    case 'all':
      return a.state
  }
}

export interface Numbers {
  up: number
  upAfter: number
  flights: number
  flightsAfter: number
}

export function useSchoolState() {
  const [state, act] = useReducer(next, null, () => fresh(null))
  const [ready, setReady] = useState(false)
  const [planned, setPlanned] = useState<{ plan: Plan; reasons: { lesson: string; rooms: Taken[] }[][]; key: object } | null>(null)
  const [failed, setFailed] = useState(false)
  const [moment, setMoment] = useState<Moment>({ day: 0, period: -1 })

  useEffect(() => {
    void load().then(k => {
      if (k) act({ do: 'all', state: { own: k.school, wishes: k.wishes, shown: k.shown } })
      setReady(true)
    })
  }, [])
  useEffect(() => {
    if (ready) void save({ v: 1, school: state.own, wishes: state.wishes, shown: state.shown })
  }, [state, ready])

  const base = state.own ?? SAMPLE
  const { wishes, shown } = state
  const school = useMemo(() => loosened(base, wishes.loose), [base, wishes.loose])
  const mine = useMemo(() => lessonsOf(school, wishes.who), [school, wishes.who])
  const ids = useMemo(() => new Set(mine.map(l => l.id)), [mine])

  const latest = useRef<object>({})
  useEffect(() => {
    if (!shown || !ready) return
    const key = (latest.current = { school, wishes })
    setFailed(false)
    work({ do: 'plan', school, ask: askOf(school, wishes) }).then(
      p => latest.current === key && setPlanned({ ...p, key }),
      () => latest.current === key && setFailed(true),
    )
  }, [school, wishes, shown, ready])

  // An old plan stays on the screen until the new one is there, unless it belongs to somebody else.
  const plan = shown && planned && (planned.key as { wishes: Wishes }).wishes.who === wishes.who && (planned.key as { school: School }).school.rooms === school.rooms ? planned.plan : null
  const reasons = plan ? planned!.reasons : []

  const numbers = useMemo<Numbers>(() => {
    const reach = new Map(school.rooms.map(r => [r.id, r]))
    const to = new Map(plan?.moves.map(m => [m.lesson, m.to]))
    const isUp = (room: string | null) => room !== null && reach.get(room)?.stepFree === false
    return {
      up: mine.filter(l => isUp(l.room)).length,
      upAfter: mine.filter(l => isUp(to.get(l.id) ?? l.room)).length,
      flights: flights(school, ids),
      flightsAfter: flights(school, ids, plan),
    }
  }, [school, mine, ids, plan])

  const lesson = useMemo(() => new Map(school.lessons.map(l => [l.id, l])), [school])
  const room = useMemo(() => new Map<string, Room>(school.rooms.map(r => [r.id, r])), [school])
  const go = useCallback((day: number, period: number) => setMoment({ day, period }), [])

  return { ready, school, isSample: state.own === null, wishes, shown, plan, reasons, failed, busy: shown && !plan && !failed, mine, ids, numbers, lesson, room, moment, go, act }
}

export type SchoolState = ReturnType<typeof useSchoolState>
export const SchoolContext = createContext<SchoolState | null>(null)
export const useSchool = () => use(SchoolContext)!
