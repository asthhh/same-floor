import type { Lesson, Room, School } from '../src/core/types.ts'
import { all, one, parseXml, text, type Node } from './xml.ts'

export interface RealSchool {
  school: School
  country: string
  /** Everybody whose week is known: classes, students, or teachers when the file names nobody else. */
  people: { id: string; kind: 'class' | 'student' | 'teacher'; lessons: string[] }[]
}

/**
 * Reads a school of the XHSTT archive together with its best finished timetable.
 * Format: Post, Kingston et al., "XHSTT: an XML archive for high school timetabling problems in different countries".
 */
export function readXhstt(src: string): RealSchool {
  const root = one(parseXml(src), 'HighSchoolTimetableArchive')!
  const inst = one(root, 'Instances/Instance')!
  const typeOf = new Map(all(inst, 'Resources/Resource').map(r => [r.at.Id, one(r, 'ResourceType')!.at.Reference]))
  const nameOf = new Map(all(inst, 'Resources/Resource').map(r => [r.at.Id, text(r, 'Name') || r.at.Id]))
  const kindOf = (id: string) => typeOf.get(id)?.toLowerCase() ?? ''

  const days: string[] = []
  const when = new Map<string, { day: number; period: number }>()
  const count: number[] = []
  const inOrder: string[] = []
  for (const t of all(inst, 'Times/Time')) {
    const d = one(t, 'Day')?.at.Reference ?? 'week'
    if (!days.includes(d)) {
      days.push(d)
      count.push(0)
    }
    const day = days.indexOf(d)
    when.set(t.at.Id, { day, period: count[day]++ })
    inOrder.push(t.at.Id)
  }

  const groupRooms = new Map<string, string[]>()
  for (const r of all(inst, 'Resources/Resource')) {
    if (kindOf(r.at.Id) !== 'room') continue
    for (const g of all(r, 'ResourceGroups/ResourceGroup')) groupRooms.set(g.at.Reference, [...(groupRooms.get(g.at.Reference) ?? []), r.at.Id])
  }

  // Which rooms will do for an event: only the rules the school marked as required.
  const eventsIn = new Map<string, string[]>()
  const events = new Map<string, Node>()
  for (const e of all(inst, 'Events/Event')) {
    events.set(e.at.Id, e)
    const course = one(e, 'Course')
    for (const g of [...all(e, 'EventGroups/EventGroup'), ...(course ? [course] : [])]) eventsIn.set(g.at.Reference, [...(eventsIn.get(g.at.Reference) ?? []), e.at.Id])
  }
  const allowed = new Map<string, Set<string>>()
  for (const c of all(inst, 'Constraints/PreferResourcesConstraint')) {
    if (text(c, 'Required') !== 'true') continue
    const will = new Set([...all(c, 'ResourceGroups/ResourceGroup').flatMap(g => groupRooms.get(g.at.Reference) ?? []), ...all(c, 'Resources/Resource').map(r => r.at.Reference)])
    if (![...will].some(r => kindOf(r) === 'room')) continue
    const who = [...all(c, 'AppliesTo/Events/Event').map(e => e.at.Reference), ...all(c, 'AppliesTo/EventGroups/EventGroup').flatMap(g => eventsIn.get(g.at.Reference) ?? [])]
    for (const e of who) {
      const key = `${e}|${text(c, 'Role')}`
      const had = allowed.get(key)
      allowed.set(key, had ? new Set([...had].filter(r => will.has(r))) : will)
    }
  }

  let best: { lessons: Lesson[]; people: Map<string, string[]>; bad: number } | null = null
  for (const sol of all(root, 'SolutionGroups/SolutionGroup/Solution')) {
    const lessons: Lesson[] = []
    const people = new Map<string, string[]>()
    const inRoom = new Set<string>()
    let bad = 0
    for (const s of all(sol, 'Events/Event')) {
      const e = events.get(s.at.Reference)!
      const time = when.get(one(s, 'Time')?.at.Reference ?? one(e, 'Time')?.at.Reference ?? '')
      if (!time) {
        bad++
        continue
      }
      const span = +(text(s, 'Duration') || text(e, 'Duration') || 1)
      const given = all(e, 'Resources/Resource')
      const got = [
        ...given.filter(r => r.at.Reference).map(r => ({ id: r.at.Reference, role: text(r, 'Role') })),
        ...all(s, 'Resources/Resource').map(r => ({ id: r.at.Reference, role: text(r, 'Role') })),
      ]
      const rooms = got.filter(r => kindOf(r.id) === 'room')
      bad += given.filter(r => !r.at.Reference && one(r, 'ResourceType')?.at.Reference === 'Room').length - all(s, 'Resources/Resource').filter(r => kindOf(r.at.Reference) === 'room').length
      const of = (k: string) => got.filter(r => kindOf(r.id) === k).map(r => r.id)
      rooms.forEach((r, i) => {
        const id = `${s.at.Reference}@${one(s, 'Time')?.at.Reference ?? 'fixed'}${rooms.length > 1 ? `/${i + 1}` : ''}#${lessons.length}`
        for (let k = 0; k < span; k++) {
          const cell = `${time.day} ${time.period + k} ${r.id}`
          if (inRoom.has(cell)) bad++
          inRoom.add(cell)
        }
        const will = allowed.get(`${s.at.Reference}|${r.role}`)
        lessons.push({
          id,
          ...time,
          span: Math.min(span, count[time.day] - time.period),
          classes: of('class'),
          subject: text(e, 'Name'),
          teachers: of('teacher'),
          room: r.id,
          needs: '',
          ...(will ? { onlyIn: [...will] } : {}),
        })
        // A student is in one of the rooms of a shared event: the first room for the first of them, and so on.
        for (const p of [...of('class'), ...of('student')]) if (rooms.length === 1 || i === hash(p + s.at.Reference) % rooms.length) people.set(p, [...(people.get(p) ?? []), id])
        for (const p of of('teacher')) if (rooms.length === 1 || of('teacher').indexOf(p) % rooms.length === i) people.set(`t:${p}`, [...(people.get(`t:${p}`) ?? []), id])
      })
    }
    if (!best || bad < best.bad) best = { lessons, people, bad }
  }
  if (!best) throw new Error('no finished timetable in this file')

  const hasPupils = [...best.people.keys()].some(k => !k.startsWith('t:'))
  return {
    country: text(inst, 'MetaData/Country'),
    school: {
      name: text(inst, 'MetaData/Name'),
      days,
      periods: Math.max(...count),
      rooms: all(inst, 'Resources/Resource').filter(r => kindOf(r.at.Id) === 'room').map(r => ({ id: r.at.Id, floor: 0, kind: '', stepFree: true, lend: true }) satisfies Room),
      lessons: best.lessons,
    },
    people: [...best.people].filter(([k]) => !hasPupils || !k.startsWith('t:')).map(([k, lessons]) => ({ id: nameOf.get(k.replace(/^t:/, '')) ?? k, kind: k.startsWith('t:') ? 'teacher' : kindOf(k) === 'student' ? 'student' : 'class', lessons })),
  }
}

function hash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}
