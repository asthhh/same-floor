import { readAsc } from './asc.ts'
import { readList } from './list.ts'
import { assemble, type Read } from './school.ts'
import { toCells } from './table.ts'
import { readWall } from './wall.ts'

export type { Read, Remark } from './school.ts'

/** Reads whatever was pasted or dropped. null: there is no timetable in it. */
export function read(text: string, name = ''): Read | null {
  // Leading tabs are empty cells of the first row, so only blank lines go.
  const src = text.replace(/^(?:[ \t]*\r?\n)+/, '').trimEnd()
  if (!src.trim()) return null
  let got: { rows: Parameters<typeof assemble>[0]; skipped: string[] } | null
  let how: Read['how']
  if (src.trimStart().startsWith('<')) {
    const doc = new DOMParser().parseFromString(src.trimStart(), 'application/xml')
    if (doc.getElementsByTagName('card').length === 0) return null
    got = readAsc(doc)
    how = 'asc'
  } else {
    const cells = toCells(src)
    got = readList(cells)
    how = 'list'
    if (!got) {
      got = readWall(cells)
      how = 'wall'
    }
  }
  if (!got || got.rows.length === 0) return null
  const out = assemble(got.rows, how, name)
  if (got.skipped.length) out.remarks.unshift({ kind: 'skipped', count: got.skipped.length, example: got.skipped[0] })
  return out
}
