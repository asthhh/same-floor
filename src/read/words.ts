/** What people write in timetables, in the languages the program speaks. */

const DAYS: string[][] = [
  ['monday', 'mon', 'понедельник', 'пн', 'пон', 'дүйсенбі', 'дс', 'дүй'],
  ['tuesday', 'tue', 'tues', 'вторник', 'вт', 'втор', 'сейсенбі', 'сс', 'сей'],
  ['wednesday', 'wed', 'среда', 'ср', 'сред', 'сәрсенбі', 'сәр'],
  ['thursday', 'thu', 'thur', 'thurs', 'четверг', 'чт', 'чет', 'бейсенбі', 'бс', 'бей'],
  ['friday', 'fri', 'пятница', 'пт', 'пят', 'жұма', 'жм', 'жұм'],
  ['saturday', 'sat', 'суббота', 'сб', 'суб', 'сенбі', 'сн', 'сен'],
  ['sunday', 'sun', 'воскресенье', 'вс', 'жексенбі', 'жс', 'жек'],
]
const bare = (s: string) => s.toLowerCase().replace(/[.,:;()№#"«»]/g, ' ').replace(/\s+/g, ' ').trim()

/** 0 for Monday … 6 for Sunday, or -1. */
export function weekday(s: string): number {
  const w = bare(s).replace(/\s/g, '')
  return w ? DAYS.findIndex(d => d.includes(w)) : -1
}

export type Column = 'day' | 'period' | 'class' | 'part' | 'subject' | 'teacher' | 'room' | 'size' | 'span' | 'id'
const COLUMNS: Record<Column, string[]> = {
  day: ['day', 'weekday', 'day of week', 'день', 'день недели', 'күн', 'апта күні', 'күні'],
  period: ['period', 'lesson', 'lesson no', 'lesson number', 'hour', 'no', 'урок', 'урока', 'номер урока', 'урок по счету', 'сабақ', 'сабақ нөмірі'],
  class: ['class', 'classes', 'form', 'students', 'students set', 'students sets', 'класс', 'классы', 'сынып', 'сыныптар'],
  part: ['part', 'group', 'half', 'группа', 'подгруппа', 'топ'],
  subject: ['subject', 'course', 'title', 'предмет', 'дисциплина', 'название', 'пән'],
  teacher: ['teacher', 'teachers', 'staff', 'учитель', 'учителя', 'преподаватель', 'педагог', 'мұғалім', 'мұғалімі'],
  room: ['room', 'rooms', 'classroom', 'кабинет', 'каб', 'аудитория', 'ауд', 'комната', 'бөлме', 'кабинеті'],
  size: ['size', 'pupils', 'number of students', 'учеников', 'количество', 'человек', 'чел', 'оқушы саны', 'оқушылар'],
  span: ['length', 'duration', 'span', 'длительность', 'ұзақтығы'],
  id: ['activity id', 'id'],
}
export function column(s: string): Column | null {
  const w = bare(s)
  return (Object.keys(COLUMNS) as Column[]).find(c => COLUMNS[c].includes(w)) ?? null
}

/** 5A, 10 Б, 7-В, 11«А», 9 */
export const looksLikeClass = (s: string) => /^\d{1,2}(\s*[-–]?\s*["«']?\p{L}{1,2}\d?["»']?)?$/u.test(s.trim())

const GYM = /^(gym|gymnasium|sports? hall|спорт\.? ?зал|спортивный зал|с\/?з|спортзал.*|спорт залы?)$/iu
/** The room in a text such as 'Algebra 204', 'каб. 12', '(B7)'. */
export function roomIn(s: string): { room: string; rest: string } | null {
  const t = s.trim()
  if (GYM.test(t)) return { room: t, rest: '' }
  const m = /^(.*?)[\s,;(\n]*(?:каб(?:инет)?\.?|ауд(?:итория)?\.?|room|rm\.?|№|каб\.? ?№)?\s*\(?((?:\p{L}{1,2}[-.]?)?\d{1,4}\p{L}?|gym|спортзал|спорт\.? ?зал|с\/з)\)?$/iu.exec(t)
  return m ? { room: m[2], rest: m[1].replace(/[\s,;(\n]+$/, '') } : null
}

/** Special rooms are recognised by what is taught there. */
const KINDS: { kind: string; subject: RegExp; lend: boolean }[] = [
  { kind: 'gym', subject: /^(pe|p\.e\.|sports?|physical ed.*|physical training|gym.*|физ-?ра|физ(ическая)?\.? ?культ.*|физкульт.*|дене (тәрбие|шынықтыру).*)$/iu, lend: false },
  { kind: 'chemistry lab', subject: /^(chem.*|хим.*)$/iu, lend: true },
  { kind: 'physics lab', subject: /^(physics.*|физика.*)$/iu, lend: true },
  { kind: 'computers', subject: /^(comput.*|ict|it|informat.*|coding|programming.*|информ.*|икт|ақпарат.*|цифровая грам.*|цифрлық сауат.*)$/iu, lend: false },
  { kind: 'workshop', subject: /^(tech.*|d&t|dt|wood.*|metal.*|craft.*|design and tech.*|труд.*|технолог.*|худ.*труд.*|көркем еңбек.*|еңбек.*)$/iu, lend: false },
]
export const kindFor = (subject: string) => KINDS.find(k => k.subject.test(subject.trim())) ?? null
export const lends = (kind: string) => KINDS.find(k => k.kind === kind)?.lend ?? true

/** 204 is on the second floor: the first digit of a three-digit number. Floors count from 0. */
export function floorByNumber(room: string): number | null {
  const m = /(?:^|\D)(\d)\d\d\p{L}?$/u.exec(room)
  return m && m[1] !== '0' ? +m[1] - 1 : null
}
