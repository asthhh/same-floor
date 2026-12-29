import type { School } from '../core/types.ts'
import type { Wishes } from './who.ts'

/** What is kept between visits. `school` is null while the made-up school is open. */
export interface Kept {
  v: 1
  school: School | null
  wishes: Wishes
  shown: boolean
}

const open = () =>
  new Promise<IDBDatabase>((yes, no) => {
    const r = indexedDB.open('same-floor', 1)
    r.onupgradeneeded = () => r.result.createObjectStore('kept')
    r.onsuccess = () => yes(r.result)
    r.onerror = () => no(r.error)
  })

const deal = async <T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
  const db = await open()
  try {
    return await new Promise<T>((yes, no) => {
      const r = f(db.transaction('kept', mode).objectStore('kept'))
      r.onsuccess = () => yes(r.result)
      r.onerror = () => no(r.error)
    })
  } finally {
    db.close()
  }
}

/** Private windows may refuse to keep anything; the page then simply starts afresh. */
export const load = () => deal<Kept | undefined>('readonly', s => s.get('now')).then(k => (isKept(k) ? k : null), () => null)
export const save = (k: Kept) => deal('readwrite', s => s.put(k, 'now')).then(() => {}, () => {})

export function isKept(x: unknown): x is Kept {
  const k = x as Kept
  if (!k || k.v !== 1 || !k.wishes?.who || !Array.isArray(k.wishes.pinned)) return false
  return k.school === null || isSchool(k.school)
}

const text = (x: unknown): x is string => typeof x === 'string'
export function isSchool(x: unknown): x is School {
  const s = x as School
  return (
    !!s && text(s.name) && Array.isArray(s.days) && s.days.every(text) && Number.isInteger(s.periods) && s.periods > 0 && s.periods <= 40 &&
    Array.isArray(s.rooms) && s.rooms.every(r => text(r.id) && Number.isInteger(r.floor) && text(r.kind) && typeof r.stepFree === 'boolean') &&
    Array.isArray(s.lessons) && s.lessons.every(l => text(l.id) && Number.isInteger(l.day) && Number.isInteger(l.period) && Number.isInteger(l.span) && Array.isArray(l.classes) && Array.isArray(l.teachers) && (l.room === null || text(l.room)))
  )
}
