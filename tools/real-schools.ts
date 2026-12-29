/**
 * Tries the planner on real schools from the XHSTT archive (not included here). Their lessons, teachers and rooms
 * are real; the finished timetables in the archive were made by researchers' programs.
 *
 *   npx tsx tools/real-schools.ts <folder with the archive's .xml files>
 *
 * For everybody in the file, one at a time: suppose this person can't take the stairs.
 * How many lessons can come down, and how many lessons of other classes have to move for that?
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ready, type Ready } from '../src/core/ready.ts'
import { Board } from '../src/core/board.ts'
import type { School } from '../src/core/types.ts'
import { dice } from '../test/random.ts'
import { readXhstt } from './xhstt.ts'

const folder = process.argv[2]
if (!folder) throw new Error('say where the archive is')

/** `floors: 'numbers'`: the room numbers tell the floor (R407 is on the fourth). Elsewhere the floors are not in the data. */
const files: { file: string; name: string; country: string; floors: 'numbers' | 'unknown' }[] = [
  { file: 'FI-PB-98', name: 'FinlandCollege', country: 'Finland', floors: 'numbers' },
  { file: 'FI-MP-06', name: 'FinlandSecondarySchool', country: 'Finland', floors: 'numbers' },
  { file: 'FI-WP-06', name: 'FinlandHighSchool', country: 'Finland', floors: 'numbers' },
  { file: 'AU-BG-98', name: 'BGHS98', country: 'Australia', floors: 'unknown' },
  { file: 'AU-SA-96', name: 'SAHS96', country: 'Australia', floors: 'unknown' },
  { file: 'AU-TE-99', name: 'TES99', country: 'Australia', floors: 'unknown' },
  { file: 'DK-FG-12', name: 'FalkonG2012', country: 'Denmark', floors: 'unknown' },
  { file: 'DK-HG-12', name: 'HasserG2012', country: 'Denmark', floors: 'unknown' },
  { file: 'DK-VG-09', name: 'VejenG2009', country: 'Denmark', floors: 'unknown' },
  { file: 'NL-KP-03', name: 'Kottenpark2003', country: 'Netherlands', floors: 'unknown' },
  { file: 'NL-KP-05', name: 'Kottenpark2005', country: 'Netherlands', floors: 'unknown' },
  { file: 'NL-KP-09', name: 'Kottenpark2009', country: 'Netherlands', floors: 'unknown' },
  { file: 'UK-SP-06', name: 'StPaul', country: 'England', floors: 'unknown' },
  { file: 'US-WS-09', name: 'WHS09', country: 'USA', floors: 'unknown' },
]

const FLOORS = 3
const DEALS = 6

/** R023 is in the cellar, R1xx is the street floor in Finland, R407 is three flights up. Rooms with letters keep to themselves. */
function byNumber(s: School): School {
  const level = (id: string) => {
    const m = /^R(\d)\d\d$/.exec(id)
    return m ? +m[1] - 1 : null
  }
  const rooms = s.rooms.map(r => {
    const f = level(r.id)
    return { ...r, floor: Math.abs(f ?? 0), stepFree: f === 0, kind: f === null ? r.id : '' }
  })
  const kind = new Map(rooms.map(r => [r.id, r.kind]))
  return { ...s, rooms: rooms.map(r => (r.kind ? { ...r, stepFree: true, lend: false } : r)), lessons: s.lessons.map(l => ({ ...l, needs: kind.get(l.room!) ?? '' })) }
}

/** The data has no floors: deal the rooms out to three equal floors. The first deal keeps the order of the list. */
function dealt(s: School, deal: number): School {
  const order = s.rooms.map((_, i) => i)
  if (deal > 0) {
    const d = dice(deal * 1009)
    for (let i = order.length - 1; i > 0; i--) {
      const j = d.int(i + 1)
      ;[order[i], order[j]] = [order[j], order[i]]
    }
  }
  const floor = new Map(order.map((room, i) => [room, Math.floor((i * FLOORS) / order.length)]))
  return { ...s, rooms: s.rooms.map((r, i) => ({ ...r, floor: floor.get(i)!, stepFree: floor.get(i) === 0 })) }
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
const mid = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]

const rows = []
const everyone: Ready[] = []
for (const f of files) {
  const real = readXhstt(readFileSync(join(folder, `${f.file}.xml`), 'utf8'))
  const people = real.people.filter(p => p.lessons.length >= 10).map(p => ({ id: p.id, lessons: p.lessons, stairs: 'never' as const }))
  const deals = f.floors === 'numbers' ? [byNumber(real.school)] : Array.from({ length: DEALS }, (_, i) => dealt(real.school, i))
  const t0 = performance.now()
  const runs = deals.map(s => ready(s, people, new Board(s)))
  const ms = (performance.now() - t0) / (runs.length * people.length)
  const got = runs.flat()
  everyone.push(...got)
  const up = sum(got.map(r => r.up))
  rows.push({
    school: f.name,
    country: f.country,
    floors: f.floors === 'numbers' ? 'from the room numbers' : `${FLOORS}, dealt ${DEALS} times`,
    rooms: real.school.rooms.length,
    lessons: real.school.lessons.length,
    people: people.length,
    who: [...new Set(real.people.map(p => p.kind))].join(' and '),
    up: +(up / got.length).toFixed(1),
    downPercent: +((100 * (up - sum(got.map(r => r.stuck)))) / up).toFixed(1),
    freePercent: +((100 * sum(got.map(r => r.free))) / up).toFixed(1),
    clearWeekPercent: +((100 * got.filter(r => r.stuck === 0).length) / got.length).toFixed(1),
    othersMedian: mid(got.map(r => r.gives)),
    provenPercent: +((100 * got.filter(r => r.proven).length) / got.length).toFixed(1),
    msEach: +ms.toFixed(1),
  })
  console.log(JSON.stringify(rows.at(-1)))
}
const up = sum(everyone.map(r => r.up))
const total = {
  timetables: rows.length,
  countries: new Set(rows.map(r => r.country)).size,
  people: sum(rows.map(r => r.people)),
  weeks: everyone.length,
  downPercent: +((100 * (up - sum(everyone.map(r => r.stuck)))) / up).toFixed(1),
  freePercent: +((100 * sum(everyone.map(r => r.free))) / up).toFixed(1),
  clearWeekPercent: +((100 * everyone.filter(r => r.stuck === 0).length) / everyone.length).toFixed(1),
  provenPercent: +((100 * everyone.filter(r => r.proven).length) / everyone.length).toFixed(1),
}
console.log(total)
writeFileSync(new URL('../docs/real-schools.json', import.meta.url), JSON.stringify({ total, rows }, null, 1) + '\n')
