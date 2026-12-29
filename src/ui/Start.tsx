import { useId } from 'react'
import { byName } from '../core/week.ts'
import { dayName, kindName, useWords } from '../words/index.ts'
import { Plate } from './Plate.tsx'
import { useGlide } from './Band.tsx'
import { lessonName, whoName } from './names.ts'
import { useSchool } from './school.ts'
import { classesOf, partsOf, teachersOf } from './who.ts'

/** The question, the button, and what came out of it. */
export function Start() {
  const s = useSchool()
  return s.shown && s.plan ? <Done /> : <Question />
}

function Question() {
  const s = useSchool()
  const t = useWords()
  const { who, stairs } = s.wishes
  const id = useId()
  const floors = new Set(s.school.rooms.map(r => r.floor)).size
  const name = s.isSample ? (t.code === 'en' ? 'School 21' : t.code === 'ru' ? 'Школа 21' : '21-мектеп') : s.school.name || t.own.title
  const parts = who.kind === 'class' ? partsOf(s.school, who.id) : []
  return (
    <div className="start">
      <h1>{t.start.title}</h1>
      <p className="lead">{s.numbers.up > 0 ? t.start.lead(name, floors, whoName(who), s.numbers.up) : t.start.leadFree(whoName(who))}</p>

      <form
        onSubmit={e => {
          e.preventDefault()
          s.act({ do: 'show', on: true })
        }}
      >
        <div className="field">
          <label htmlFor={`${id}w`}>{t.start.who}</label>
          <select
            id={`${id}w`}
            value={`${who.kind}|${who.id}`}
            onChange={e => {
              const [kind, name] = e.target.value.split('|') as ['class' | 'teacher', string]
              s.act({ do: 'who', who: { kind, id: name, part: kind === 'class' ? (partsOf(s.school, name)[0] ?? '') : '' } })
            }}
          >
            <optgroup label={t.start.someone}>
              {classesOf(s.school).map(c => (
                <option key={c} value={`class|${c}`}>
                  {c}
                </option>
              ))}
            </optgroup>
            <optgroup label={t.start.teacher}>
              {teachersOf(s.school).map(x => (
                <option key={x} value={`teacher|${x}`}>
                  {x}
                </option>
              ))}
            </optgroup>
          </select>
          {parts.length > 1 && (
            <select aria-label={t.start.group} value={who.part} onChange={e => s.act({ do: 'who', who: { ...who, part: e.target.value } })}>
              {parts.map(p => (
                <option key={p} value={p}>
                  {t.half(p)}
                </option>
              ))}
            </select>
          )}
        </div>
        <fieldset>
          <legend>{t.start.stairs}</legend>
          {(['never', 'once'] as const).map(x => (
            <label key={x} className="pick">
              <input type="radio" name={`${id}s`} checked={stairs === x} onChange={() => s.act({ do: 'stairs', stairs: x })} />
              <span>{t.start[x]}</span>
            </label>
          ))}
        </fieldset>
        <button type="submit" className="main" disabled={s.busy}>
          {s.busy ? t.start.wait : who.kind === 'teacher' ? t.start.goTeacher : t.start.go}
        </button>
        {s.failed && <p role="alert">{t.done.unsure}</p>}
      </form>
      {s.isSample && (
        <p className="small">
          {t.start.madeUp} <a href="#/school">{t.start.own}</a>
        </p>
      )}
    </div>
  )
}

function Done() {
  const s = useSchool()
  const t = useWords()
  const plan = s.plan!
  const { who, stairs } = s.wishes
  const name = whoName(who)
  const down = plan.moves.filter(m => m.must).length
  const gives = plan.moves.length - down
  const givers = [...new Set(plan.moves.filter(m => !m.must).flatMap(m => s.lesson.get(m.lesson)!.classes))].sort(byName)
  const left = plan.stuck.length
  const title = left > 0 ? t.done.titlePart(name, left) : stairs === 'once' ? t.done.titleOnce(name) : t.done.title(name)
  const shown = useGlide(gives)
  return (
    <div className="start" aria-live="polite">
      <h1>{title}</h1>
      <dl className="sums">
        <div>
          <dt>{t.done.down}</dt>
          <dd>{down}</dd>
        </div>
        <div>
          <dt>{t.done.others(t.and(givers))}</dt>
          <dd>{Math.round(shown)}</dd>
        </div>
      </dl>
      <p className="lead">{plan.proven ? (plan.tellProven && plan.tell.length > 0 ? t.done.leastTold : t.done.least) : t.done.unsure}</p>
      <p className="row">
        <a className="main" href="#/changes">
          {t.done.see}
        </a>
        <button type="button" className="quiet" onClick={() => s.act({ do: 'show', on: false })}>
          {t.done.before}
        </button>
      </p>
      {left > 0 && <Left />}
    </div>
  )
}

/** Lessons that could not come down, why, and what can be done about each. */
export function Left() {
  const s = useSchool()
  const t = useWords()
  return (
    <section className="left">
      <h2>{t.done.left}</h2>
      <ul>
        {s.plan!.stuck.map(({ lesson, why }) => {
          const l = s.lesson.get(lesson)!
          const r = l.room ? s.room.get(l.room) : undefined
          const kind = l.needs ? kindName(t, l.needs) : ''
          const same = s.school.rooms.filter(x => x.kind === l.needs)
          return (
            <li key={lesson}>
              <p>
                <button type="button" className="link" onClick={() => s.go(l.day, l.period)}>
                  {dayName(t, s.school.days[l.day])}, {t.lessons(l.period, l.span)}
                </button>{' '}
                {lessonName(t, l)} {r && <Plate room={r.id} />}
              </p>
              <p className="small">{why === 'pinned' ? t.done.pinned : why === 'full' ? t.done.full : l.needs && same.length === 1 && r ? t.done.noRoom(kind, t.floor(r.floor)) : t.done.noKind}</p>
              {why === 'none' && l.needs && (
                <button type="button" className="quiet" onClick={() => s.act({ do: 'add', list: 'loose', id: lesson })}>
                  {t.done.loosen(kind)}
                </button>
              )}
              {why === 'pinned' && (
                <button type="button" className="quiet" onClick={() => s.act({ do: 'drop', list: 'pinned', id: lesson })}>
                  {t.changes.undo}
                </button>
              )}
            </li>
          )
        })}
      </ul>
      <p>
        <a href="#/any">{t.done.fix}</a>
      </p>
    </section>
  )
}
