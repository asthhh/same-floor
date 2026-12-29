/**
 * Makes the school that the page opens with. The school does not exist; its rules are ordinary ones:
 * nobody is in two places at once, no gaps in a class's day, teachers keep to their own rooms.
 *
 *   npx tsx tools/make-school.ts
 */
import { writeFileSync } from 'node:fs'
import type { Lesson, Room, School } from '../src/core/types.ts'
import { dice } from '../test/random.ts'

const d = dice(20261229)
const room = (id: string, floor: number, seats: number, kind = '', lend = true): Room => ({ id, floor, kind, seats, stepFree: floor === 0, lend })

const rooms: Room[] = [
  room('101', 0, 32), room('102', 0, 32), room('103', 0, 32), room('104', 0, 28), room('105', 0, 16),
  room('106', 0, 32, 'chemistry lab'), room('107', 0, 18, 'workshop', false), room('108', 0, 16, 'computers', false), room('Gym', 0, 64, 'gym', false),
  room('201', 1, 32), room('202', 1, 32), room('203', 1, 28), room('204', 1, 32), room('205', 1, 32), room('206', 1, 26),
  room('207', 1, 16), room('208', 1, 16), room('209', 1, 16, 'computers', false), room('210', 1, 18, 'workshop', false),
  room('301', 2, 32, 'physics lab'), room('302', 2, 32), room('303', 2, 32), room('304', 2, 28), room('305', 2, 32),
  room('306', 2, 32), room('307', 2, 26), room('308', 2, 16), room('309', 2, 32),
]

const classes: { id: string; year: number; size: number }[] = []
for (const [year, letters] of [[5, 'ABC'], [6, 'ABC'], [7, 'ABC'], [8, 'ABC'], [9, 'ABC'], [10, 'AB'], [11, 'AB']] as const)
  for (const c of letters) classes.push({ id: `${year}${c}`, year, size: year >= 10 ? 21 + d.int(5) : 24 + d.int(8) })

/** Lessons a week. `half`: the class splits in two groups. `double`: two periods in a row. `lab`: one of them is lab work. */
interface Course { subject: string; week: number; half?: boolean; double?: boolean; lab?: string; needs?: string }
const plan = (y: number): Course[] => [
  ...(y <= 6 ? [{ subject: 'Mathematics', week: 5 }] : [{ subject: 'Algebra', week: y >= 10 ? 4 : 3 }, { subject: 'Geometry', week: 2 }]),
  { subject: 'Language', week: y <= 6 ? 4 : 3 },
  { subject: 'Literature', week: y >= 9 ? 3 : 2 },
  { subject: 'English', week: 3, half: true },
  { subject: 'History', week: y >= 8 ? 3 : 2 },
  ...(y <= 6 ? [{ subject: 'Science', week: 2 }] : [{ subject: 'Biology', week: 2 }, { subject: 'Physics', week: y >= 9 ? 3 : 2, lab: 'physics lab' }, { subject: 'Chemistry', week: y === 7 ? 1 : 2, lab: 'chemistry lab' }]),
  ...(y >= 7 && y <= 9 ? [{ subject: 'Geography', week: 2 }] : []),
  ...(y <= 7 ? [{ subject: 'Art', week: 1 }] : []),
  ...(y <= 6 ? [{ subject: 'Music', week: 1 }] : []),
  { subject: 'Computing', week: 1, half: true, needs: 'computers' },
  ...(y <= 7 ? [{ subject: 'Technology', week: 1, half: true, double: true, needs: 'workshop' }] : []),
  { subject: 'Sport', week: 2, needs: 'gym' },
]

/** Teachers, the rooms they teach in, and what they teach. */
const staff: [name: string, base: string, subjects: string[], years: number[]][] = [
  ['Ms Akhmetova', '101', ['Mathematics'], [5]], ['Mr Kim', '102', ['Mathematics'], [6]],
  ['Ms Orazova', '103', ['Language', 'Literature'], [5]], ['Ms Petrova', '104', ['Language', 'Literature'], [6]],
  ['Ms Suleimenova', '101', ['Science'], [5, 6]], ['Ms Park', '102', ['History'], [5, 6]],
  ['Mr Bekov', '106', ['Chemistry'], [7, 8, 9, 10, 11]],
  ['Ms Tulegenova', '201', ['Algebra', 'Geometry'], [7]], ['Mr Ivanov', '202', ['Algebra', 'Geometry'], [8]],
  ['Ms Lee', '302', ['Algebra', 'Geometry'], [9]], ['Mr Abdrakhmanov', '303', ['Algebra', 'Geometry'], [10]], ['Ms Yessenova', '309', ['Algebra', 'Geometry'], [11]],
  ['Ms Nurgalieva', '204', ['Language', 'Literature'], [7]], ['Ms Volkova', '205', ['Language', 'Literature'], [8]],
  ['Mr Dzhumabaev', '305', ['Language', 'Literature'], [9]], ['Ms Kasymova', '306', ['Language', 'Literature'], [10]], ['Ms Morozova', '307', ['Language', 'Literature'], [11]],
  ['Mr Seitov', '304', ['History'], [7, 8]], ['Ms Baimukhanova', '304', ['History'], [9, 10, 11]],
  ['Ms Zhunusova', '203', ['Biology'], [7, 8]], ['Ms Pak', '203', ['Biology'], [9, 10, 11]],
  ['Mr Omarov', '301', ['Physics'], [7, 8]], ['Ms Sultanova', '301', ['Physics'], [9, 10, 11]],
  ['Mr Sokolov', '206', ['Geography'], [7, 8, 9]], ['Ms Ertaeva', '206', ['Art', 'Music'], [5, 6, 7]],
  ['Ms Brown', '207', ['English'], []], ['Ms Alieva', '208', ['English'], []], ['Mr Tan', '308', ['English'], []], ['Ms Iskakova', '105', ['English'], []], ['Ms Romanova', '308', ['English'], []], ['Mr Serik', '207', ['English'], []],
  ['Mr Yun', '108', ['Computing'], []], ['Ms Amanova', '209', ['Computing'], []],
  ['Mr Karimov', '107', ['Technology'], []], ['Ms Sadykova', '210', ['Technology'], []],
  ['Mr Nazarov', 'Gym', ['Sport'], [5, 6, 7]], ['Ms Kuznetsova', 'Gym', ['Sport'], [8, 9, 10, 11]],
]
const load = new Map(staff.map(s => [s[0], 0]))
const teach = (subject: string, year: number, not?: string) => {
  const can = staff.filter(s => s[2].includes(subject) && (s[3].length === 0 || s[3].includes(year)) && s[0] !== not)
  return can.sort((a, b) => load.get(a[0])! - load.get(b[0])!)[0]
}

interface Unit { cls: number; course: Course; staff: (typeof staff)[number][]; span: number; lab: boolean }
const units: Unit[][] = classes.map((c, cls) =>
  plan(c.year).flatMap(course => {
    const first = teach(course.subject, c.year)
    const who = course.half ? [first, teach(course.subject, c.year, first[0])] : [first]
    const n = course.double ? 1 : course.week
    who.forEach(w => load.set(w[0], load.get(w[0])! + n * (course.double ? 2 : 1)))
    return Array.from({ length: n }, (_, i) => ({ cls, course, staff: who, span: course.double ? 2 : 1, lab: !!course.lab && i === 0 }))
  }),
)
console.log('busiest teachers', [...load].sort((a, b) => b[1] - a[1]).slice(0, 6))

// Every class gets its days: as even as possible, never a gap.
const DAYS = 5
const PERIODS = 7
type Spot = { unit: Unit | null; day: number; period: number; tail?: boolean }
let doubles = 0
const weeks: Spot[][] = units.map(us => {
  const n = us.reduce((a, u) => a + u.span, 0)
  const spots: Spot[] = []
  for (let day = 0; day < DAYS; day++) {
    const len = Math.floor(n / DAYS) + (day < n % DAYS ? 1 : 0)
    if (len > PERIODS) throw new Error('too many lessons')
    for (let period = 0; period < len; period++) spots.push({ unit: null, day, period })
  }
  // The workshops are both needed for a double lesson, so every class gets a time of its own.
  for (const u of us.filter(x => x.span === 2)) {
    const at = spots.findIndex(s => s.day === doubles % DAYS && s.period === (doubles < DAYS ? 2 : 0))
    spots[at].unit = u
    spots[at + 1].unit = u
    spots[at + 1].tail = true
    doubles++
  }
  const rest = us.filter(x => x.span === 1)
  for (const s of spots) if (!s.unit) s.unit = rest.splice(d.int(rest.length), 1)[0]
  return spots
})

/** What is wrong with the timetable: clashes weigh most, then two lessons of one subject in a day. */
const PLACES: Record<string, number> = { gym: 2, computers: 2, workshop: 2, 'physics lab': 1, 'chemistry lab': 1 }
const count = new Map<string, number>()
let now = 0
const weigh = (key: string, n: number) => (key[0] === 't' ? Math.max(0, n - 1) * 10 : key[0] === 'k' ? Math.max(0, n - PLACES[key.split('|')[2]]) * 10 : Math.max(0, n - 1) * 1.5)
const bump = (key: string, by: number) => {
  const n = count.get(key) ?? 0
  now += weigh(key, n + by) - weigh(key, n)
  count.set(key, n + by)
}
const put = (s: Spot, by: number) => {
  const u = s.unit!
  for (const x of u.staff) bump(`t|${s.day} ${s.period}|${x[0]}`, by)
  const need = u.course.needs ?? (u.lab ? u.course.lab! : '')
  if (need) bump(`k|${s.day} ${s.period}|${need}`, by * u.staff.length)
  if (!s.tail) bump(`s|${s.day} ${u.cls}|${u.course.subject}`, by)
}
for (const w of weeks) for (const s of w) put(s, 1)
let heat = 8
for (let i = 0; i < 6_000_000 && now > 0; i++, heat = Math.max(0.25, heat * 0.999998)) {
  const w = weeks[d.int(weeks.length)]
  const a = w[d.int(w.length)]
  const b = w[d.int(w.length)]
  if (a === b || a.unit!.span === 2 || b.unit!.span === 2 || a.unit!.course === b.unit!.course) continue
  const was = now
  const swap = () => {
    put(a, -1)
    put(b, -1)
    ;[a.unit, b.unit] = [b.unit, a.unit]
    put(a, 1)
    put(b, 1)
  }
  swap()
  if (now > was && !d.chance(Math.exp((was - now) / heat))) swap()
}
console.log('left to complain about', now)

// Rooms: the teacher's own when it is free, otherwise the nearest that fits.
const lessons: Lesson[] = []
const inRoom = new Map<string, number>()
const free = (r: Room, day: number, period: number, span: number) =>
  Array.from({ length: span }, (_, i) => inRoom.get(`${day} ${period + i} ${r.id}`) ?? 0).every(n => n === 0 || (r.kind === 'gym' && n < 2))
const todo = weeks.flatMap((w, cls) => w.filter(s => !s.tail).map(s => ({ ...s, cls }))).sort((a, b) => a.day - b.day || a.period - b.period || (b.unit!.lab ? 1 : 0) - (a.unit!.lab ? 1 : 0) || (a.unit!.course.half ? 1 : 0) - (b.unit!.course.half ? 1 : 0))
let homeless = 0
for (const s of todo) {
  const u = s.unit!
  const c = classes[s.cls]
  u.staff.forEach((who, half) => {
    const needs = u.course.needs ?? (u.lab ? u.course.lab! : '')
    const size = u.course.half ? Math.ceil(c.size / 2) : c.size
    const base = rooms.find(r => r.id === who[1])
    const will = (r: Room) => (needs ? r.kind === needs : r.kind === '' || r.lend) && r.seats! >= size && free(r, s.day, s.period, u.span)
    const near = rooms.filter(will).sort((a, b) => Math.abs(a.floor - (base?.floor ?? 1)) - Math.abs(b.floor - (base?.floor ?? 1)) || (a.kind ? 1 : 0) - (b.kind ? 1 : 0) || a.seats! - b.seats! || a.id.localeCompare(b.id))
    const r = base && will(base) ? base : near[0]
    if (!r) {
      homeless++
      return
    }
    for (let i = 0; i < u.span; i++) inRoom.set(`${s.day} ${s.period + i} ${r.id}`, (inRoom.get(`${s.day} ${s.period + i} ${r.id}`) ?? 0) + 1)
    lessons.push({
      id: `${c.id}-${s.day}${s.period}${u.staff.length > 1 ? 'ab'[half] : ''}`,
      day: s.day,
      period: s.period,
      span: u.span,
      classes: [c.id],
      ...(u.staff.length > 1 ? { part: String(half + 1) } : {}),
      subject: u.course.subject,
      teachers: [who[0]],
      room: r.id,
      needs,
      size,
    })
  })
}
console.log('lessons', lessons.length, 'without a room', homeless)

const school: School = { name: 'School 21', days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], periods: PERIODS, rooms, lessons }
writeFileSync(new URL('../src/data/sample.json', import.meta.url), JSON.stringify(school))
