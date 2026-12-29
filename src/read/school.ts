import type { Lesson, Room, School } from '../core/types.ts'
import { byName } from '../core/week.ts'
import { floorByNumber, kindFor, lends, weekday } from './words.ts'

/** One lesson as it was written, before anything is guessed about it. */
export interface Row {
  day: string
  /** As written on the timetable, usually from 1. */
  period: number
  span?: number
  classes: string[]
  part?: string
  subject: string
  teachers: string[]
  rooms: string[]
  size?: number
}

/** Something the person should know about what was read. */
export interface Remark {
  kind: 'no room' | 'together' | 'skipped' | 'guessed floors' | 'unknown floors'
  count: number
  example: string
}

export interface Read {
  school: School
  remarks: Remark[]
  how: 'list' | 'wall' | 'asc'
}

/** Builds a school out of the rows: days in order, double lessons joined, floors and special rooms guessed. */
export function assemble(rows: Row[], how: Read['how'], name = ''): Read {
  const remarks: Remark[] = []
  const note = (kind: Remark['kind'], example: string) => {
    const r = remarks.find(x => x.kind === kind)
    if (r) r.count++
    else remarks.push({ kind, count: 1, example })
  }

  const seen = [...new Set(rows.map(r => r.day))]
  const order = seen.every(d => weekday(d) >= 0) ? [...seen].sort((a, b) => weekday(a) - weekday(b)) : seen
  const first = Math.min(1, ...rows.map(r => r.period))
  const periods = Math.max(1, ...rows.map(r => r.period - first + (r.span ?? 1)))

  // A class in two rooms at once has split in two.
  const apart = rows.flatMap(r =>
    r.rooms.length < 2 ? [{ ...r, room: r.rooms[0] ?? null }] : r.rooms.map((room, i) => ({ ...r, room, part: r.part ?? String(i + 1), teachers: r.teachers.length === r.rooms.length ? [r.teachers[i]] : r.teachers })),
  )
  const lessons: Lesson[] = []
  const open = new Map<string, Lesson>()
  const used = new Set<string>()
  apart.sort((a, b) => order.indexOf(a.day) - order.indexOf(b.day) || a.period - b.period)
  for (const r of apart) {
    const day = order.indexOf(r.day)
    const period = r.period - first
    const what = [day, r.classes.join('+'), r.part ?? '', r.subject, r.teachers.join('+'), r.room].join('|')
    const before = open.get(what)
    if (before && before.period + before.span === period) {
      before.span += r.span ?? 1
      continue
    }
    let id = `${r.classes.join('+') || r.teachers[0] || 'x'}-${day}${period}${r.part ?? ''}`
    while (used.has(id)) id += "'"
    used.add(id)
    if (r.room === null) note('no room', `${r.classes.join(', ')} ${r.subject}`)
    const l: Lesson = { id, day, period, span: r.span ?? 1, classes: r.classes, ...(r.part ? { part: r.part } : {}), subject: r.subject, teachers: r.teachers, room: r.room, needs: '', ...(r.size ? { size: r.size } : {}) }
    lessons.push(l)
    open.set(what, l)
  }

  const inRoom = new Map<string, Lesson[]>()
  for (const l of lessons) if (l.room !== null) inRoom.set(l.room, [...(inRoom.get(l.room) ?? []), l])
  const rooms: Room[] = [...inRoom].map(([id, here]) => {
    // Most of what is taught in a room says what kind of room it is.
    const kinds = new Map<string, number>()
    for (const l of here) {
      const k = kindFor(l.subject)?.kind
      if (k) kinds.set(k, (kinds.get(k) ?? 0) + 1)
    }
    const [top] = [...kinds].sort((a, b) => b[1] - a[1])
    const named = /gym|sport|спорт|с\/з/iu.test(id)
    const kind = named ? 'gym' : top && top[1] >= here.length * 0.6 ? top[0] : ''
    const floor = named ? 0 : floorByNumber(id)
    if (floor === null) note('unknown floors', id)
    else if (!named) note('guessed floors', id)
    return { id, floor: floor ?? 0, kind, stepFree: (floor ?? 0) === 0, lend: lends(kind) }
  })
  const kindOf = new Map(rooms.map(r => [r.id, r.kind]))
  for (const l of lessons) {
    const kind = l.room === null ? '' : kindOf.get(l.room)!
    if (kind && (kindFor(l.subject)?.kind === kind || !lends(kind))) l.needs = kind
  }

  const cell = new Map<string, string>()
  for (const l of lessons) {
    if (l.room === null || kindOf.get(l.room) === 'gym') continue
    const k = `${l.day} ${l.period} ${l.room}`
    if (cell.has(k)) note('together', `${cell.get(k)}, ${l.classes.join(', ')}: ${l.room}`)
    cell.set(k, l.classes.join(', '))
  }

  return { how, remarks, school: { name, days: order, periods, rooms: rooms.sort((a, b) => a.floor - b.floor || byName(a.id, b.id)), lessons } }
}
