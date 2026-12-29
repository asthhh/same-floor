import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { renderSVG } from 'uqr'
import { toLink, type Note, type NoteRow } from '../core/link.ts'
import type { Move } from '../core/types.ts'
import { byName } from '../core/week.ts'
import { dayName, subjectName, useWords } from '../words/index.ts'
import { Plate } from './Plate.tsx'
import { NoteList } from './NotePage.tsx'
import { useSchool } from './school.ts'

type Printing = { kind: 'list'; note: Note } | { kind: 'signs' } | null

/** A list for every class and teacher that has to know, as a link, a code or a sheet of paper. */
export function Tell() {
  const s = useSchool()
  const t = useWords()
  const [printing, setPrinting] = useState<Printing>(null)
  const { plan, lesson, school } = s

  const lists = useMemo(() => {
    const by = { classes: new Map<string, Move[]>(), teachers: new Map<string, Move[]>() }
    for (const m of plan?.moves ?? []) {
      const l = lesson.get(m.lesson)!
      for (const k of ['classes', 'teachers'] as const) for (const x of l[k]) by[k].set(x, [...(by[k].get(x) ?? []), m])
    }
    const row = (m: Move): NoteRow => {
      const l = lesson.get(m.lesson)!
      return [l.day, l.period, l.span, l.subject, l.part ?? '', m.from, m.to]
    }
    const notes = (k: 'classes' | 'teachers'): Note[] =>
      [...by[k]].sort((a, b) => byName(a[0], b[0])).map(([who, moves]) => ({ school: school.name, who, days: school.days, rows: moves.map(row).sort((a, b) => a[0] - b[0] || a[1] - b[1]) }))
    return { classes: notes('classes'), teachers: notes('teachers') }
  }, [plan, lesson, school])

  useEffect(() => {
    if (!printing) return
    const done = () => setPrinting(null)
    addEventListener('afterprint', done)
    const id = setTimeout(() => print(), 60)
    return () => {
      clearTimeout(id)
      removeEventListener('afterprint', done)
    }
  }, [printing])

  return (
    <div className="list tell">
      <h1>{t.tell.title}</h1>
      {!plan || plan.moves.length === 0 ? (
        <p className="lead">{t.changes.noneYet}</p>
      ) : (
        <>
          <p className="lead">{t.tell.lead}</p>
          <p className="row">
            <button type="button" className="main" onClick={() => setPrinting({ kind: 'signs' })}>
              {t.tell.signs}
            </button>
          </p>
          <p className="small">{t.tell.signsLead}</p>
          {(['classes', 'teachers'] as const).map(k => (
            <section key={k}>
              <h2>{t.tell[k]}</h2>
              <ul className="notes">
                {lists[k].map(n => (
                  <NoteCard key={n.who} note={n} onPrint={() => setPrinting({ kind: 'list', note: n })} />
                ))}
              </ul>
            </section>
          ))}
        </>
      )}
      {printing && createPortal(<div className="print">{printing.kind === 'list' ? <NoteList note={printing.note} /> : <Signs />}</div>, document.body)}
    </div>
  )
}

function NoteCard({ note, onPrint }: { note: Note; onPrint: () => void }) {
  const t = useWords()
  const [link, setLink] = useState('')
  const [code, setCode] = useState(false)
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    let old = false
    void toLink(note).then(c => old || setLink(`${location.origin}${location.pathname}#/note/${c}`))
    return () => {
      old = true
    }
  }, [note])
  useEffect(() => {
    if (!copied) return
    const id = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(id)
  }, [copied])
  return (
    <li>
      <p>
        <b>{note.who}</b> <span>{t.tell.count(note.rows.length)}</span>
      </p>
      <p className="row">
        <button
          type="button"
          className="quiet"
          disabled={!link}
          onClick={() => {
            navigator.clipboard.writeText(link).then(
              () => setCopied(true),
              () => (location.href = link),
            )
          }}
        >
          <span aria-live="polite">{copied ? t.tell.copied : t.tell.copy}</span>
        </button>
        <button type="button" className="quiet" aria-expanded={code} disabled={!link} onClick={() => setCode(!code)}>
          {t.tell.qr}
        </button>
        <button type="button" className="quiet" onClick={onPrint}>
          {t.tell.print}
        </button>
      </p>
      {code && (
        <a className="qr" href={link} aria-label={note.who}>
          <img alt="" src={`data:image/svg+xml,${encodeURIComponent(renderSVG(link, { ecc: 'L', border: 2 }))}`} />
        </a>
      )}
    </li>
  )
}

/** One sheet for every door behind which something is different. */
function Signs() {
  const s = useSchool()
  const t = useWords()
  const moves = s.plan!.moves
  const doors = [...new Set(moves.flatMap(m => [m.from, m.to]))].sort(byName)
  return (
    <>
      {doors.map(id => {
        const rows = moves
          .filter(m => m.from === id || m.to === id)
          .map(m => ({ m, l: s.lesson.get(m.lesson)! }))
          .sort((a, b) => a.l.day - b.l.day || a.l.period - b.l.period || (a.m.to === id ? -1 : 1))
        return (
          <section className="sign" key={id}>
            <h1>
              <Plate room={id} big />
            </h1>
            <table>
              <tbody>
                {rows.map(({ m, l }) => (
                  <tr key={m.lesson} data-in={m.to === id || undefined}>
                    <th scope="row">
                      {dayName(t, s.school.days[l.day])}, {t.lessons(l.period, l.span)}
                    </th>
                    <td>
                      {m.to === id ? (
                        <>
                          <b>{l.classes.join(', ')}</b> {subjectName(t, l.subject)}
                        </>
                      ) : (
                        t.sign.moved(`${l.classes.join(', ')}, ${subjectName(t, l.subject)}`, m.to)
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )
      })}
    </>
  )
}
