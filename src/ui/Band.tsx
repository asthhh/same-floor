import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { dayOf } from '../core/stairs.ts'
import { dayName, subjectName, useWords } from '../words/index.ts'
import { useSchool } from './school.ts'

const STEP = 30
const FLOOR = 9

/** Goes smoothly from one number to another. */
export function useGlide(to: number, ms = 900): number {
  const [now, setNow] = useState(to)
  const from = useRef(to)
  useEffect(() => {
    if (from.current === to) return
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      from.current = to
      setNow(to)
      return
    }
    const start = from.current
    const t0 = performance.now()
    let id = 0
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / ms)
      const v = start + (to - start) * (1 - (1 - k) ** 3)
      from.current = v
      setNow(v)
      if (k < 1) id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [to, ms])
  return now
}

/** The week drawn as a staircase: every step is a lesson, and it is as high as the floor. */
export function Band({ playing, onPlay, asTable, onTable }: { playing: boolean; onPlay: () => void; asTable: boolean; onTable: () => void }) {
  const s = useSchool()
  const t = useWords()
  const { school, plan, ids, moment } = s
  const P = school.periods
  const level = useMemo(() => {
    const floors = [...new Set(school.rooms.map(r => r.floor))].sort((a, b) => a - b)
    return new Map(floors.map((f, i) => [f, i]))
  }, [school.rooms])
  const mix = useGlide(plan ? 1 : 0)
  // More than five floors would push the building off the screen, so the steps get lower.
  const step = Math.min(STEP, 120 / Math.max(2, level.size))
  const tall = Math.max(2, level.size) * step + FLOOR
  const every = Math.ceil(P / 10)

  const week = useMemo(
    () =>
      school.days.map((_, d) => {
        const before = dayOf(school, ids, d)
        const after = dayOf(school, ids, d, plan)
        return Array.from({ length: P }, (_, p) => {
          const at = (steps: typeof before) => steps.find(x => p >= x.lesson.period && p < x.lesson.period + x.lesson.span)
          const b = at(before)
          const a = at(after)
          return b ? { step: b, after: a!, before: level.get(b.floor ?? 0) ?? 0, now: level.get(a!.floor ?? 0) ?? 0 } : null
        })
      }),
    [school, ids, plan, P, level],
  )

  const shape = (day: (typeof week)[number], y: (c: NonNullable<(typeof week)[number][number]>) => number) => {
    const first = day.findIndex(Boolean)
    if (first < 0) return ''
    const last = P - 1 - [...day].reverse().findIndex(Boolean)
    let d = `M${first} ${tall}`
    let h = 0
    for (let p = first; p <= last; p++) {
      const c = day[p]
      if (c) h = y(c)
      d += `V${tall - FLOOR - h * step}H${p + 1}`
    }
    return `${d}V${tall}Z`
  }

  const grid = useRef<HTMLDivElement>(null)
  const move = (e: KeyboardEvent) => {
    const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
    if (!by) return
    e.preventDefault()
    const all = [...grid.current!.querySelectorAll<HTMLButtonElement>('button')]
    const next = all[all.indexOf(document.activeElement as HTMLButtonElement) + by]
    next?.focus()
    next?.click()
  }

  const inDay = moment.period >= 0 && moment.period < P
  const now = inDay ? week[moment.day]?.[moment.period] : null
  const stays = now && now.after.room !== null && s.wishes.stairs === 'never' && s.room.get(now.after.room)?.stepFree === false
  const flat = useGlide(s.plan ? s.numbers.flightsAfter : s.numbers.flights)

  return (
    <section className="band" aria-label={t.band.chart}>
      <div className="band-now">
        <button type="button" className="play" onClick={onPlay} aria-pressed={playing}>
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
            {playing ? <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor" /> : <path d="M8 5.2v13.6L19 12z" fill="currentColor" />}
          </svg>
          <span className="unseen">{playing ? t.band.pause : t.band.play}</span>
        </button>
        <p aria-live={playing ? 'off' : 'polite'}>
          <b>
            {dayName(t, school.days[moment.day] ?? '')}
            {inDay && `, ${t.lesson(moment.period)}`}
          </b>
          <span>{now?.after.room ? t.band.at(subjectName(t, now.after.lesson.subject), now.after.room, t.floor(now.after.floor ?? 0)) : inDay ? t.band.free : t.band.play}</span>
          {stays && <em>{s.wishes.who.kind === 'teacher' ? t.band.waitsTeacher : t.band.waits}</em>}
        </p>
      </div>

      <div className="week" ref={grid} onKeyDown={move} style={{ '--days': school.days.length } as object}>
        {week.map((day, d) => (
          <div className="week-day" key={d} data-now={d === moment.day || undefined}>
            <h3>
              <span className="wide">{dayName(t, school.days[d])}</span>
              <span className="tight" aria-hidden>
                {dayName(t, school.days[d], true)}
              </span>
            </h3>
            <div className="steps" style={{ '--tall': tall } as object}>
              <svg viewBox={`0 0 ${P} ${tall}`} preserveAspectRatio="none" aria-hidden>
                {mix > 0.02 && <path className="was" d={shape(day, c => c.before)} />}
                <path className="is" d={shape(day, c => c.before + (c.now - c.before) * mix)} data-flat={mix > 0.5 || undefined} />
              </svg>
              {day.map((c, p) => {
                const on = d === moment.day && p === moment.period
                const what = c ? `${subjectName(t, c.after.lesson.subject)}, ${c.after.room === null ? '' : t.plate(c.after.room)}, ${t.floor(c.after.floor ?? 0)}` : t.band.free
                return (
                  <button key={p} type="button" tabIndex={on || (d === 0 && p === 0 && !inDay) ? 0 : -1} data-on={on || undefined} onClick={() => s.go(d, p)} title={`${dayName(t, school.days[d])}, ${t.lesson(p)}. ${what}`}>
                    <span className="unseen">{`${dayName(t, school.days[d])}, ${t.lesson(p)}. ${what}`}</span>
                    <span aria-hidden>{on || p % every === 0 ? p + 1 : ''}</span>
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="band-sum">
        <p>
          <strong>{Math.round(flat)}</strong>
          <span>{t.band.flights(Math.round(flat))}</span>
        </p>
        <button type="button" className="quiet" onClick={onTable}>
          {asTable ? t.band.asModel : t.band.asTable}
        </button>
      </div>
    </section>
  )
}
