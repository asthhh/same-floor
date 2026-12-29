import { useState } from 'react'
import type { Hour, Lesson, Move } from '../core/types.ts'
import { dayName, subjectName, useWords } from '../words/index.ts'
import { Plate, Swap } from './Plate.tsx'
import { Left } from './Start.tsx'
import { lessonName } from './names.ts'
import { useSchool } from './school.ts'

/** Every change of the plan, hour by hour, with its reason and a way to object. */
export function Changes() {
  const s = useSchool()
  const t = useWords()
  if (!s.plan) {
    return (
      <div className="list">
        <h1>{t.nav.changes}</h1>
        <p className="lead">{t.changes.noneYet}</p>
        <p>
          <button type="button" className="main" onClick={() => s.act({ do: 'show', on: true })} disabled={s.busy}>
            {s.busy ? t.start.wait : t.start.go}
          </button>
        </p>
      </div>
    )
  }
  const { plan, reasons } = s
  const down = plan.moves.filter(m => m.must).length
  return (
    <div className="list">
      <h1>{plan.moves.length ? t.changes.title(plan.moves.length) : t.changes.none}</h1>
      {plan.moves.length > 0 && (
        <p className="lead">
          {t.changes.sum(down, plan.moves.length - down)} <a href="#/tell">{t.done.tell}</a>
        </p>
      )}
      <Rules />
      {plan.stuck.length > 0 && <Left />}
      {s.school.days.map((name, d) => {
        const hours = plan.hours.map((h, i) => ({ h, reason: reasons[i] })).filter(x => x.h.day === d)
        return (
          hours.length > 0 && (
            <section key={d} className="day">
              <h2>{dayName(t, name)}</h2>
              <ol>
                {hours.map(({ h, reason }) => (
                  <HourCard key={h.periods.join()} hour={h} reason={reason} />
                ))}
              </ol>
            </section>
          )
        )
      })}
    </div>
  )
}

function HourCard({ hour, reason }: { hour: Hour; reason: ReturnType<typeof useSchool>['reasons'][number] }) {
  const s = useSchool()
  const t = useWords()
  const [open, setOpen] = useState(false)
  // A double lesson can tie two hours together although only one of them changes.
  const touched = [...new Set(hour.moves.flatMap(m => periodsOf(s.lesson.get(m.lesson)!)))].sort((a, b) => a - b)
  const [first] = touched
  const long = touched.at(-1)! - first + 1
  const here = s.moment.day === hour.day && touched.includes(s.moment.period)
  return (
    <li className="hour" data-here={here || undefined}>
      <h3>
        <button type="button" className="link" onClick={() => s.go(hour.day, first)}>
          {t.lessons(first, long)}
          <span className="unseen">. {t.changes.show}</span>
        </button>
      </h3>
      <ul>
        {[...hour.moves].sort((a, b) => s.lesson.get(a.lesson)!.period - s.lesson.get(b.lesson)!.period || +b.must - +a.must).map(m => (
          <MoveRow key={m.lesson} move={m} lesson={s.lesson.get(m.lesson)!} timed={long > 1} />
        ))}
      </ul>
      <details open={open} onToggle={e => setOpen(e.currentTarget.open)}>
        <summary>{t.changes.whyNot}</summary>
        {open && <Why hour={hour} reason={reason} />}
      </details>
    </li>
  )
}

const periodsOf = (l: Lesson) => Array.from({ length: l.span }, (_, i) => l.period + i)

function MoveRow({ move, lesson, timed }: { move: Move; lesson: Lesson; timed: boolean }) {
  const s = useSchool()
  const t = useWords()
  return (
    <li data-tone={move.must ? 'mine' : 'gave'}>
      <span className="what">
        <b>{lesson.classes.join(', ') || lesson.teachers.join(', ')}</b> {subjectName(t, lesson.subject)}
        {lesson.part && `, ${t.half(lesson.part)}`}
        <small>{[...(timed ? [t.lessons(lesson.period, lesson.span)] : []), ...(lesson.classes.length > 0 ? lesson.teachers : [])].join(', ')}</small>
      </span>
      <Swap from={move.from} to={move.to} tone={move.must ? 'mine' : 'gave'} />
      {!move.must && (
        <span className="row">
          {lesson.classes[0] && (
            <button type="button" className="tiny" onClick={() => s.act({ do: 'add', list: 'spared', id: lesson.classes[0] })}>
              {t.changes.leaveClass(lesson.classes[0])}
            </button>
          )}
          <button type="button" className="tiny" onClick={() => s.act({ do: 'add', list: 'pinned', id: lesson.id })}>
            {t.changes.leaveLesson}
          </button>
        </span>
      )}
    </li>
  )
}

/** The proof for one hour, small enough to check with a finger on the timetable. */
function Why({ hour, reason }: { hour: Hour; reason: ReturnType<typeof useSchool>['reasons'][number] }) {
  const s = useSchool()
  const t = useWords()
  return (
    <>
      {hour.must.length > 1 && <p>{t.changes.whyMany}</p>}
      {reason.map(({ lesson, rooms }) => {
        const free = rooms.find(r => r.by === null)
        const swap = rooms.some(r => r.by !== null && !r.frozen && r.couldGo.length > 0)
        return (
          <div key={lesson}>
            <p>{free ? t.changes.whyFree(hour.moves.find(m => m.lesson === lesson && rooms.some(r => r.room === m.to && r.by === null))?.to ?? free.room) : swap ? t.changes.whySwap(rooms.length) : t.changes.whyChain}</p>
            <ul className="taken">
              {rooms.map(r => (
                <li key={r.room}>
                  <Plate room={r.room} />
                  <span>
                    {r.by === null ? (
                      t.changes.empty
                    ) : (
                      <>
                        <b>{lessonName(t, s.lesson.get(r.by)!)}</b> <small>{r.frozen ? t.changes.keep : r.couldGo.length ? t.changes.canGo(r.couldGo.slice(0, 4).join(', ')) : t.changes.cantGo}</small>
                      </>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )
      })}
    </>
  )
}

/** What was asked for on top of the question, each with a way back. */
function Rules() {
  const s = useSchool()
  const t = useWords()
  const { pinned, spared, closed, loose } = s.wishes
  const what = (id: string) => {
    const l = s.lesson.get(id)
    return l ? `${lessonName(t, l)}, ${dayName(t, s.school.days[l.day], true)} ${l.period + 1}` : id
  }
  const all = [
    ...spared.map(id => ({ list: 'spared' as const, id, text: t.changes.sparedRule(id) })),
    ...pinned.map(id => ({ list: 'pinned' as const, id, text: t.changes.pinnedRule(what(id)) })),
    ...closed.map(id => ({ list: 'closed' as const, id, text: t.changes.closedRule(id) })),
    ...loose.map(id => ({ list: 'loose' as const, id, text: t.changes.looseRule(what(id)) })),
  ]
  return (
    <section className="rules">
      <h2 className={all.length ? undefined : 'unseen'}>{t.changes.rules}</h2>
      <ul>
        {all.map(r => (
          <li key={r.list + r.id}>
            <span>{r.text}</span>
            <button type="button" className="tiny" onClick={() => s.act({ do: 'drop', list: r.list, id: r.id })}>
              {t.changes.undo}
              <span className="unseen">: {r.text}</span>
            </button>
          </li>
        ))}
      </ul>
      <label className="closed">
        <span>{t.changes.closeRoom}</span>
        <select value="" onChange={e => e.target.value && s.act({ do: 'add', list: 'closed', id: e.target.value })}>
          <option value="">{t.changes.pickRoom}</option>
          {s.school.rooms.filter(r => !closed.includes(r.id)).map(r => (
            <option key={r.id} value={r.id}>
              {r.id}
            </option>
          ))}
        </select>
      </label>
    </section>
  )
}
