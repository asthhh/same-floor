import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import type { Model } from '../model/model.ts'
import { subjectName, useWords } from '../words/index.ts'
import { useSchool } from './school.ts'

/** The building with everybody in it. */
export function Stage({ model, asTable }: { model: RefObject<Model | null>; asTable: boolean }) {
  const s = useSchool()
  const t = useWords()
  const canvas = useRef<HTMLCanvasElement>(null)
  const labels = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<'loading' | 'on' | 'none'>('loading')

  useEffect(() => {
    let gone = false
    // Three.js is most of the page's weight, so the words are there before the building is.
    void import('../model/model.ts').then(({ Model: M }) => {
      if (gone) return
      try {
        model.current = new M(canvas.current!, labels.current!)
        setState('on')
      } catch {
        setState('none')
      }
    })
    return () => {
      gone = true
      model.current?.dispose()
      model.current = null
    }
  }, [model])

  const scene = useMemo(
    () => ({
      school: s.school,
      mine: s.ids,
      myClasses: new Set(s.wishes.who.kind === 'class' ? [s.wishes.who.id] : []),
      moved: s.plan ? new Map(s.plan.moves.map(m => [m.lesson, m.to])) : null,
      givers: new Set(s.plan?.moves.filter(m => !m.must).flatMap(m => s.lesson.get(m.lesson)?.classes ?? []) ?? []),
      climbs: s.wishes.stairs === 'once',
      alone: s.wishes.who.kind === 'teacher' ? t.band.aloneTeacher : t.band.alone,
    }),
    [s.school, s.ids, s.wishes.who, s.wishes.stairs, s.plan, s.lesson, t],
  )
  const had = useRef<unknown>(null)
  useEffect(() => {
    if (state !== 'on') return
    model.current!.show(scene, had.current === s.ids)
    had.current = s.ids
  }, [scene, state, model, s.ids])

  const { day, period } = s.moment
  useEffect(() => {
    if (state === 'on') void model.current!.go(day, period)
  }, [day, period, state, model])

  if (asTable || state === 'none') return <Floors />
  return (
    <div className="stage" data-state={state}>
      <canvas ref={canvas} role="img" aria-label={`${s.school.name || t.nav.building}. ${t.band.turn}`} />
      <div ref={labels} className="spots" aria-hidden />
    </div>
  )
}

/** The same hour as a table, for screen readers and for browsers without 3D. */
function Floors() {
  const s = useSchool()
  const t = useWords()
  const { day, period } = s.moment
  const to = new Map(s.plan?.moves.map(m => [m.lesson, m.to]))
  const here = s.school.lessons.filter(l => l.day === day && period >= l.period && period < l.period + l.span)
  return (
    <div className="floors">
      <table>
        <thead>
          <tr>
            <th scope="col">{t.table.room}</th>
            <th scope="col">{t.table.floor}</th>
            <th scope="col">{t.table.who}</th>
            <th scope="col">{t.table.what}</th>
          </tr>
        </thead>
        <tbody>
          {s.school.rooms.map(r => {
            const now = here.filter(l => (to.get(l.id) ?? l.room) === r.id)
            return (
              <tr key={r.id} data-mine={now.some(l => s.ids.has(l.id)) || undefined}>
                <th scope="row">{r.id}</th>
                <td>{r.floor + 1}</td>
                <td>{now.map(l => l.classes.join(', ')).join(', ')}</td>
                <td>{now.map(l => subjectName(t, l.subject)).join(', ')}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
