import type { Row } from './school.ts'

/** The XML export of aSc TimeTables: lessons say what, cards say when and where. */
export function readAsc(doc: Document): { rows: Row[]; skipped: string[]; name: string } {
  const list = (tag: string) => [...doc.getElementsByTagName(tag)]
  const at = (e: Element, a: string) => e.getAttribute(a) ?? ''
  const ids = (s: string) => s.split(',').map(x => x.trim()).filter(Boolean)
  const names = (tag: string, short = false) => new Map(list(tag).map(e => [at(e, 'id'), (short && at(e, 'short')) || at(e, 'name') || at(e, 'short')]))
  const classes = names('class')
  const subjects = names('subject')
  const teachers = names('teacher')
  const rooms = names('classroom', true)
  const groups = new Map(list('group').map(e => [at(e, 'id'), at(e, 'entireclass') === '1' ? '' : at(e, 'name')]))
  const lessons = new Map(list('lesson').map(e => [at(e, 'id'), e]))

  // Days are a mask such as 01000, explained in <daysdef>; older files have a plain number.
  const oneDay = (mask: string) => /^0*10*$/.test(mask)
  const dayNames = new Map(list('daysdef').filter(e => oneDay(at(e, 'days'))).map(e => [at(e, 'days'), at(e, 'name')]))
  const plain = new Map(list('day').map(e => [at(e, 'day'), at(e, 'name')]))
  const week = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

  const rows: Row[] = []
  const skipped: string[] = []
  for (const c of list('card')) {
    const l = lessons.get(at(c, 'lessonid'))
    const mask = at(c, 'days')
    const n = mask ? mask.indexOf('1') : parseInt(at(c, 'day'), 10)
    const period = parseInt(at(c, 'period'), 10)
    if (!l || !(n >= 0) || Number.isNaN(period)) {
      skipped.push(at(c, 'lessonid'))
      continue
    }
    const part = ids(at(l, 'groupids')).map(g => groups.get(g)).filter(Boolean).join(', ')
    const long = parseInt(at(l, 'periodspercard'), 10)
    rows.push({
      day: dayNames.get(mask) || plain.get(String(n)) || week[n] || String(n + 1),
      period,
      ...(long > 1 ? { span: long } : {}),
      classes: ids(at(l, 'classids')).map(i => classes.get(i) ?? i),
      ...(part ? { part } : {}),
      subject: subjects.get(at(l, 'subjectid')) ?? '',
      teachers: ids(at(l, 'teacherids')).map(i => teachers.get(i) ?? i),
      rooms: ids(at(c, 'classroomids') || at(c, 'classroomid')).slice(0, 1).map(i => rooms.get(i) ?? i),
    })
  }
  return { rows, skipped, name: '' }
}
