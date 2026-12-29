import type { School } from '../core/types.ts'

/** The timetable as a plain list, the same shape that `read` takes. */
export function toCsv(school: School): string {
  const q = (s: string) => (/[",\n;]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s)
  const rows = school.lessons.map(l => [school.days[l.day], l.period + 1, l.span, l.classes.join('+'), l.part ?? '', l.subject, l.teachers.join('+'), l.room ?? '', l.size ?? ''].map(x => q(String(x))).join(','))
  return ['day,lesson,length,class,group,subject,teacher,room,pupils', ...rows].join('\n') + '\n'
}

/** The timetable the way it hangs on the wall: classes across the top, "Algebra 204" in the cells. */
export function toWall(school: School, day = (d: string) => d, subject = (s: string) => s): string {
  const classes = [...new Set(school.lessons.flatMap(l => l.classes))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
  const rows = [['', '', ...classes]]
  school.days.forEach((d, i) => {
    for (let p = 0; p < school.periods; p++) {
      const cells = classes.map(c => {
        const here = school.lessons.filter(l => l.day === i && l.classes.includes(c) && p >= l.period && p < l.period + l.span)
        return here.length ? `${subject(here[0].subject)} ${here.map(l => l.room).join('/')}` : ''
      })
      if (cells.some(Boolean)) rows.push([p === 0 ? day(d) : '', String(p + 1), ...cells])
    }
  })
  return rows.map(r => r.join('\t')).join('\n')
}
