import { useId, useRef, useState, type DragEvent } from 'react'
import type { Room, School } from '../core/types.ts'
import { read, type Read } from '../read/index.ts'
import { kindFor, lends } from '../read/words.ts'
import { toCsv, toWall } from '../read/write.ts'
import { dayName, subjectName, useWords } from '../words/index.ts'
import { isSchool } from './keep.ts'
import { SAMPLE, useSchool } from './school.ts'
import { classesOf } from './who.ts'

const FLOORS = Array.from({ length: 9 }, (_, f) => f)
const KINDS = ['', 'gym', 'chemistry lab', 'physics lab', 'computers', 'workshop']

/** Bring in a timetable, say where the rooms are, and start. */
export function Own() {
  const s = useSchool()
  const t = useWords()
  const id = useId()
  const [text, setText] = useState('')
  const [bad, setBad] = useState('')
  const [got, setGot] = useState<Read | null>(null)
  const [draft, setDraft] = useState<School | null>(null)
  const [over, setOver] = useState(false)
  const rooms = useRef<HTMLHeadingElement>(null)
  const [many, setMany] = useState({ start: '', floor: 1, done: -1 })
  const school = draft ?? s.school

  const take = (source: string, name = '') => {
    const r = read(source, name)
    setGot(r)
    setBad(r ? '' : t.own.bad)
    if (!r) return
    setDraft(r.school)
    requestAnimationFrame(() => rooms.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }
  const takeFile = async (f: File | undefined) => {
    if (!f) return
    let body = await f.text()
    // Old spreadsheets save Cyrillic in the Windows encoding, which reads as nonsense in UTF-8.
    if (body.includes('\uFFFD')) body = new TextDecoder('windows-1251').decode(await f.arrayBuffer())
    if (f.name.endsWith('.json')) {
      try {
        const x: unknown = JSON.parse(body)
        if (!isSchool(x)) throw new Error()
        setBad('')
        setGot(null)
        setDraft(x)
      } catch {
        setBad(t.own.badFile)
      }
      return
    }
    setText(body.slice(0, 400_000))
    take(body, f.name.replace(/\.\w+$/, ''))
  }
  const change = (room: Room, by: Partial<Room>) => setDraft({ ...school, rooms: school.rooms.map(r => (r.id === room.id ? { ...r, ...by } : r)) })
  const file = (name: string, body: string, type: string) => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([body], { type }))
    a.download = name
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  const drop = (e: DragEvent) => {
    e.preventDefault()
    setOver(false)
    void takeFile(e.dataTransfer.files[0])
  }

  return (
    <div className="page own">
      <h1>{t.own.title}</h1>
      <p className="lead">{t.own.lead}</p>

      <section>
        <label htmlFor={`${id}t`}>
          <h2>{t.own.paste}</h2>
        </label>
        <p>{t.own.hint}</p>
        <textarea
          id={`${id}t`}
          value={text}
          data-over={over || undefined}
          spellCheck={false}
          rows={9}
          onChange={e => setText(e.target.value)}
          onDragOver={e => {
            e.preventDefault()
            setOver(true)
          }}
          onDragLeave={() => setOver(false)}
          onDrop={drop}
          aria-describedby={bad ? `${id}b` : undefined}
          aria-invalid={bad ? true : undefined}
        />
        <p className="row">
          <button type="button" className="main" onClick={() => take(text)} disabled={!text.trim()}>
            {t.own.read}
          </button>
          <label className="quiet file">
            {t.own.drop}
            <input type="file" accept=".csv,.tsv,.txt,.xml,.json" onChange={e => void takeFile(e.target.files?.[0])} />
          </label>
        </p>
        <p className="small">
          {t.own.examples}{' '}
          <button type="button" className="link" onClick={() => setText(toWall(SAMPLE, d => dayName(t, d), x => subjectName(t, x)))}>
            {t.own.exWall}
          </button>
          ,{' '}
          <button type="button" className="link" onClick={() => setText(toCsv(SAMPLE))}>
            {t.own.exList}
          </button>
        </p>
        {bad && (
          <p role="alert" id={`${id}b`} className="bad">
            {bad}
          </p>
        )}
        {got && (
          <div role="status" className="got">
            <p className="big">{t.own.got(got.school.lessons.length, got.school.rooms.length, classesOf(got.school).length)}</p>
            <ul>
              {got.remarks.map(r => (
                <li key={r.kind}>{t.own.remarks[r.kind](r.count, r.example)}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section>
        <h2 ref={rooms}>{t.own.rooms}</h2>
        <p>{t.own.roomsLead}</p>
        <p className="row">
          <label className="named">
            {t.own.name}
            <input value={school.name} onChange={e => setDraft({ ...school, name: e.target.value })} />
          </label>
        </p>
        <form
          className="bulk"
          onSubmit={e => {
            e.preventDefault()
            const start = many.start.trim().toLowerCase()
            const those = new Set(school.rooms.filter(r => start && r.id.toLowerCase().startsWith(start)).map(r => r.id))
            if (those.size) setDraft({ ...school, rooms: school.rooms.map(r => (those.has(r.id) ? { ...r, floor: many.floor, stepFree: many.floor === 0 } : r)) })
            setMany({ ...many, done: those.size })
          }}
        >
          <label htmlFor={`${id}m`}>{t.own.many}</label>
          <input id={`${id}m`} value={many.start} size={7} onChange={e => setMany({ ...many, start: e.target.value, done: -1 })} />
          <label htmlFor={`${id}f`}>{t.own.manyFloor}</label>
          <select id={`${id}f`} value={many.floor} onChange={e => setMany({ ...many, floor: +e.target.value, done: -1 })}>
            {FLOORS.map(f => (
              <option key={f} value={f}>
                {f + 1}
              </option>
            ))}
          </select>
          <button type="submit" className="quiet" disabled={!many.start.trim()}>
            {t.own.set}
          </button>
          <span role="status">{many.done >= 0 && t.own.setDone(many.done)}</span>
        </form>
        <div className="scroll" tabIndex={0} role="region" aria-label={t.own.rooms}>
          <table className="rooms">
            <thead>
              <tr>
                {[t.own.room, t.own.floorCol, t.own.noSteps, t.own.kind, t.own.lend, t.own.seats].map(x => (
                  <th scope="col" key={x}>
                    {x}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {school.rooms.map(r => (
                <tr key={r.id}>
                  <th scope="row">{r.id}</th>
                  <td>
                    <select aria-label={`${r.id}: ${t.own.floorCol}`} value={r.floor} onChange={e => change(r, { floor: +e.target.value, stepFree: e.target.value === '0' })}>
                      {FLOORS.map(f => (
                        <option key={f} value={f}>
                          {f + 1}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <input type="checkbox" aria-label={`${r.id}: ${t.own.noSteps}`} checked={r.stepFree} onChange={e => change(r, { stepFree: e.target.checked })} />
                  </td>
                  <td>
                    <select aria-label={`${r.id}: ${t.own.kind}`} value={r.kind} onChange={e => change(r, { kind: e.target.value, lend: lends(e.target.value) })}>
                      {[...new Set([...KINDS, r.kind])].map(k => (
                        <option key={k} value={k}>
                          {k === '' ? t.own.ordinary : (t.kinds[k] ?? k)}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>{r.kind !== '' && <input type="checkbox" aria-label={`${r.id}: ${t.own.lend}`} checked={r.lend} onChange={e => change(r, { lend: e.target.checked })} />}</td>
                  <td>
                    <input
                      type="number"
                      min={1}
                      max={999}
                      aria-label={`${r.id}: ${t.own.seats}`}
                      value={r.seats ?? ''}
                      onChange={e => {
                        const v = parseInt(e.target.value, 10)
                        change(r, { seats: v > 0 ? v : undefined })
                      }}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="row">
          <button
            type="button"
            className="main"
            disabled={!draft}
            onClick={() => {
              s.act({ do: 'open', school: withNeeds(draft!, got?.school ?? s.school) })
              location.hash = '#/'
            }}
          >
            {t.own.use}
          </button>
          <button type="button" className="quiet" onClick={() => file(`${school.name || 'school'}.json`, JSON.stringify(school), 'application/json')}>
            {t.own.save}
          </button>
          <button type="button" className="quiet" onClick={() => file(`${school.name || 'timetable'}.csv`, `\uFEFF${toCsv(school)}`, 'text/csv')}>
            {t.own.csv}
          </button>
          {!s.isSample && (
            <button
              type="button"
              className="quiet"
              onClick={() => {
                s.act({ do: 'open', school: null })
                location.hash = '#/'
              }}
            >
              {t.own.back}
            </button>
          )}
        </p>
      </section>
    </div>
  )
}

/** When a room is given another purpose, its lessons need that purpose if they are of that subject or nothing else fits there. */
function withNeeds(s: School, before: School): School {
  const was = new Map(before.rooms.map(r => [r.id, r.kind]))
  const now = new Map(s.rooms.map(r => [r.id, r]))
  return {
    ...s,
    lessons: s.lessons.map(l => {
      const r = l.room === null ? undefined : now.get(l.room)
      if (!r || was.get(r.id) === r.kind) return l
      return { ...l, needs: r.kind && (!r.lend || kindFor(l.subject)?.kind === r.kind) ? r.kind : '' }
    }),
  }
}
