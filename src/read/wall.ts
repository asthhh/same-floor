import { column, looksLikeClass, roomIn, weekday } from './words.ts'
import type { Row } from './school.ts'

/**
 * The timetable as it hangs on the wall: classes across the top, days and lessons down the side,
 * "Algebra 204" in the cells, or the room in a narrow column of its own.
 */
export function readWall(cells: string[][]): { rows: Row[]; skipped: string[] } | null {
  let head = -1
  let most = 1
  cells.slice(0, 12).forEach((r, i) => {
    // A bare number may be a class, a lesson or a room; '9B' can only be a class.
    const n = r.filter(looksLikeClass).reduce((a, c) => a + (/\p{L}/u.test(c) ? 3 : 1), 0)
    if (n > most) {
      most = n
      head = i
    }
  })
  if (head < 0) return null
  const width = Math.max(...cells.map(r => r.length))
  const names = Array.from({ length: width }, (_, i) => cells[head][i] ?? '')
  const firstClass = names.findIndex(looksLikeClass)
  const body = cells.slice(head + 1)
  const col = (i: number) => body.map(r => r[i] ?? '').filter(Boolean)

  // To the left of the classes: a column with days (often merged) and one with lesson numbers.
  let dayCol = -1
  let noCol = -1
  for (let i = 0; i < firstClass; i++) {
    const c = col(i)
    if (dayCol < 0 && c.length && c.filter(x => weekday(x) >= 0).length >= c.length * 0.6) dayCol = i
    else if (noCol < 0 && c.length && c.filter(x => /^\d{1,2}\b/.test(x)).length >= c.length * 0.6) noCol = i
  }
  if (noCol < 0) return null

  const classes: { name: string; at: number; roomAt: number }[] = []
  for (let i = firstClass; i < width; i++) {
    if (!looksLikeClass(names[i])) continue
    const next = names[i + 1] ?? ''
    const beside = i + 1 < width && !looksLikeClass(next) && (next === '' || column(next) === 'room')
    const alone = beside ? col(i + 1) : []
    const isRooms = alone.length > 0 && alone.filter(x => x.split('/').every(p => roomIn(p)?.rest === '')).length >= alone.length * 0.6
    classes.push({ name: names[i].replace(/\s+/g, ''), at: i, roomAt: isRooms ? i + 1 : -1 })
  }

  const rows: Row[] = []
  const skipped: string[] = []
  let day = ''
  for (const r of body) {
    const filled = r.filter(Boolean)
    if (filled.length === 0) continue
    // Some timetables put the day on a line of its own.
    if (filled.length === 1 && weekday(filled[0]) >= 0) {
      day = filled[0]
      continue
    }
    if (dayCol >= 0 && r[dayCol]) day = r[dayCol]
    const period = parseInt(r[noCol] ?? '', 10)
    if (Number.isNaN(period) || !day) {
      skipped.push(filled.join(' ').slice(0, 60))
      continue
    }
    for (const c of classes) {
      const cell = r[c.at] ?? ''
      if (!cell || /^[-–—]+$/.test(cell)) continue
      if (c.roomAt >= 0) {
        rows.push({ day, period, classes: [c.name], subject: cell.replace(/\n/g, ' '), teachers: [], rooms: (r[c.roomAt] ?? '').split(/\s*[/,;\n]\s*/).filter(Boolean) })
        continue
      }
      rows.push({ day, period, classes: [c.name], ...cellOf(cell) })
    }
  }
  return { rows, skipped }
}

/** 'English 201/207', 'Algebra (204)', or subject, teacher and room under each other. */
function cellOf(cell: string): { subject: string; rooms: string[]; teachers: string[] } {
  const lines = cell.split('\n').map(s => s.trim()).filter(Boolean)
  const flat = lines.join(' ')
  const pair = /^(.*?)[\s(]+((?:\p{L}{0,2}\d{1,4}\p{L}?)(?:\s*[/,]\s*\p{L}{0,2}\d{1,4}\p{L}?)+)\)?$/u.exec(flat)
  if (pair) return { subject: pair[1].trim(), rooms: pair[2].split(/\s*[/,]\s*/), teachers: [] }
  const found = roomIn(flat)
  if (!found) return { subject: flat, rooms: [], teachers: [] }
  if (lines.length === 3) return { subject: lines[0], teachers: [lines[1]], rooms: [found.room] }
  return { subject: found.rest || flat, rooms: [found.room], teachers: [] }
}
