import type { School } from '../core/types.ts'

/** The timetable as a plain list, the same shape that `read` takes. */
export function toCsv(school: School): string {
  const q = (s: string) => (/[",\n;]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s)
  const rows = school.lessons.map(l => [school.days[l.day], l.period + 1, l.span, l.classes.join('+'), l.part ?? '', l.subject, l.teachers.join('+'), l.room ?? '', l.size ?? ''].map(x => q(String(x))).join(','))
  return ['day,lesson,length,class,group,subject,teacher,room,pupils', ...rows].join('\n') + '\n'
}
