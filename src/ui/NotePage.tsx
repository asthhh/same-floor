import { useEffect, useState } from 'react'
import { fromLink, type Note } from '../core/link.ts'
import { dateName, dayName, subjectName, useWords } from '../words/index.ts'
import { Swap } from './Plate.tsx'

/** What a class sees when it opens its link. */
export function NotePage({ code }: { code: string }) {
  const t = useWords()
  const [note, setNote] = useState<Note | null | 'wait'>('wait')
  useEffect(() => {
    let old = false
    void fromLink(code).then(n => old || setNote(n))
    return () => {
      old = true
    }
  }, [code])
  if (note === 'wait') return null
  if (!note) return <p className="lead broken">{t.note.broken}</p>
  return (
    <div className="page note-page">
      <NoteList note={note} />
      <p className="row noprint">
        <button type="button" className="main" onClick={() => print()}>
          {t.note.print}
        </button>
      </p>
    </div>
  )
}

export function NoteList({ note }: { note: Note }) {
  const t = useWords()
  return (
    <article className="note">
      <h1>{t.note.title(note.who)}</h1>
      <p className="lead">
        {note.until && <b>{t.note.until(dateName(t, note.until))} </b>}
        {t.note.lead}
      </p>
      {note.days.map((d, i) => {
        const rows = note.rows.filter(r => r[0] === i)
        return (
          rows.length > 0 && (
            <section key={i}>
              <h2>{dayName(t, d)}</h2>
              <ul>
                {rows.map(([, period, span, subject, part, from, to]) => (
                  <li key={`${period}${part}`}>
                    <span className="when">{t.lessons(period, span)}</span>
                    <b>
                      {subjectName(t, subject)}
                      {part && `, ${t.half(part)}`}
                    </b>
                    <Swap from={from} to={to} tone="mine" />
                  </li>
                ))}
              </ul>
            </section>
          )
        )
      })}
    </article>
  )
}
