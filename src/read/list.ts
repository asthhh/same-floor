import { column, type Column } from './words.ts'
import type { Row } from './school.ts'

const several = (s: string) => s.split(/\s*[,;+&]\s*|\s+\/\s+/).map(x => x.trim()).filter(Boolean)

/** One lesson per line, with a heading that names the columns. Exports of most timetable programs look like this. */
export function readList(cells: string[][]): { rows: Row[]; skipped: string[] } | null {
  const at = cells.slice(0, 8).findIndex(r => {
    const got = new Set(r.map(column))
    return got.has('day') && got.has('period') && (got.has('class') || got.has('teacher')) && (got.has('room') || got.has('subject'))
  })
  if (at < 0) return null
  const col = new Map<Column, number>()
  cells[at].forEach((c, i) => {
    const k = column(c)
    if (k && !col.has(k)) col.set(k, i)
  })
  const rows: Row[] = []
  const skipped: string[] = []
  let day = ''
  for (const r of cells.slice(at + 1)) {
    if (r.every(c => c === '')) continue
    const get = (k: Column) => (col.has(k) ? (r[col.get(k)!] ?? '') : '')
    // Merged cells arrive empty below the first one.
    day = get('day') || day
    const period = parseInt(get('period'), 10)
    const classes = several(get('class'))
    const teachers = several(get('teacher'))
    if (!day || Number.isNaN(period) || (classes.length === 0 && teachers.length === 0)) {
      skipped.push(r.filter(Boolean).join(' ').slice(0, 60))
      continue
    }
    const size = parseInt(get('size'), 10)
    const span = parseInt(get('span'), 10)
    rows.push({
      day,
      period,
      classes,
      ...(get('part') ? { part: get('part') } : {}),
      subject: get('subject'),
      teachers,
      rooms: get('room').split(/\s*[,;/]\s*/).filter(Boolean),
      ...(size > 0 ? { size } : {}),
      ...(span > 1 ? { span } : {}),
    })
  }
  return { rows, skipped }
}
