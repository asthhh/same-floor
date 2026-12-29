import type { Lesson } from '../core/types.ts'
import { subjectName, type Words } from '../words/index.ts'
import type { Who } from './who.ts'

export const whoName = (w: Who) => w.id
/** 'Algebra, 9B' or 'English, 9B, group 1'. */
export const lessonName = (t: Words, l: Lesson) => [subjectName(t, l.subject), ...l.classes, ...(l.part ? [t.half(l.part)] : [])].join(', ')
/** Who comes to a lesson: its classes, or the teacher's group when the school doesn't name classes. */
export const groupOf = (l?: Lesson) => (l ? (l.classes.length ? l.classes : l.teachers) : [])
