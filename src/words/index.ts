import { createContext, use } from 'react'
import { weekday } from '../read/words.ts'
import { en, type Words } from './en.ts'
import { kk } from './kk.ts'
import { ru } from './ru.ts'

export type { Words }
export const LANGUAGES: Words[] = [en, ru, kk]

/** The language asked for last time, or the browser's, or English. */
export function firstLanguage(): Words {
  let kept: string | null = null
  try {
    kept = localStorage.getItem('language')
  } catch {
    // Storage may be switched off.
  }
  const wanted = [kept, ...navigator.languages].map(x => x?.slice(0, 2))
  return wanted.map(w => LANGUAGES.find(l => l.code === w)).find(Boolean) ?? en
}

export const WordsContext = createContext<Words>(en)
export const useWords = () => use(WordsContext)

/** Days are shown in the reader's language when they are ordinary weekdays, and as written otherwise. */
export const dayName = (t: Words, written: string, short = false) => {
  const d = weekday(written)
  return d < 0 ? written : (short ? t.daysShort : t.days)[d]
}
/** Subjects of the made-up school are translated; everybody else's stay as they were written. */
export const subjectName = (t: Words, subject: string) => t.subjects[subject] ?? subject
export const kindName = (t: Words, kind: string) => t.kinds[kind] ?? kind
/** 2027-02-12 the way it is said in the reader's language. */
export const dateName = (t: Words, iso: string) => {
  const d = new Date(`${iso}T12:00:00`)
  return Number.isNaN(d.getTime()) ? iso : new Intl.DateTimeFormat(t.code, { day: 'numeric', month: 'long', year: 'numeric' }).format(d)
}
