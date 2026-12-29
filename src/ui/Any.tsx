import { useEffect, useState } from 'react'
import type { Fix, Score } from '../core/fix.ts'
import type { Ready } from '../core/ready.ts'
import { byName } from '../core/week.ts'
import { kindName, useWords } from '../words/index.ts'
import { work } from './ask.ts'
import { useSchool } from './school.ts'
import { everyClass, partsOf } from './who.ts'

/** The same question for every class, and what one change to the building would do for all of them. */
export function Any() {
  const s = useSchool()
  const t = useWords()
  const [all, setAll] = useState<Ready[] | null>(null)
  const [fix, setFix] = useState<{ now: Score; fixes: Fix[] } | null>(null)

  useEffect(() => {
    let old = false
    const people = everyClass(s.school)
    setAll(null)
    setFix(null)
    void work({ do: 'any', school: s.school, people }).then(r => {
      if (old) return
      setAll(r.sort((a, b) => byName(a.id, b.id)))
      void work({ do: 'fix', school: s.school, people }).then(f => old || setFix(f))
    })
    return () => {
      old = true
    }
  }, [s.school])

  const most = Math.max(1, ...(all ?? []).map(r => r.up))
  return (
    <div className="list any">
      <h1>{t.any.title}</h1>
      <p className="lead">{t.any.lead}</p>
      {!all && <p role="status">{t.any.working}</p>}
      {all && (
        <>
          <p className="big">{t.any.clear(all.filter(r => r.stuck === 0).length, all.length)}</p>
          <ul className="key" aria-hidden>
            <li data-k="free">{t.any.free}</li>
            <li data-k="swap">{t.any.swap}</li>
            <li data-k="stuck">{t.any.stuck}</li>
          </ul>
          <table>
            <thead>
              <tr>
                <th scope="col">{t.any.cls}</th>
                <th scope="col">{t.any.up}</th>
                <th scope="col" className="num">
                  {t.any.others}
                </th>
              </tr>
            </thead>
            <tbody>
              {all.map(r => {
                const swap = r.up - r.stuck - r.free
                return (
                  <tr key={r.id} data-on={s.wishes.who.id === r.id || undefined}>
                    <th scope="row">
                      <button
                        type="button"
                        className="link"
                        onClick={() => {
                          s.act({ do: 'who', who: { kind: 'class', id: r.id, part: partsOf(s.school, r.id)[0] ?? '' } })
                          s.act({ do: 'show', on: true })
                          location.hash = '#/'
                        }}
                      >
                        {r.id}
                      </button>
                    </th>
                    <td>
                      <span className="unseen">{`${t.any.free} ${r.free}, ${t.any.swap} ${swap}, ${t.any.stuck} ${r.stuck}`}</span>
                      <span className="bar" aria-hidden style={{ width: `${(r.up / most) * 100}%` }}>
                        {r.free > 0 && <i data-k="free" style={{ flex: r.free }}>{r.free}</i>}
                        {swap > 0 && <i data-k="swap" style={{ flex: swap }}>{swap}</i>}
                        {r.stuck > 0 && <i data-k="stuck" style={{ flex: Math.max(r.stuck, most * 0.05) }}>{r.stuck}</i>}
                      </span>
                    </td>
                    <td className="num">{r.gives}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </>
      )}

      <h2>{t.any.fixTitle}</h2>
      <p>{t.any.fixLead}</p>
      {!fix && <p role="status">{t.any.working}</p>}
      {fix && fix.now.stuck === 0 && <p className="big">{t.any.nothing}</p>}
      {fix && fix.now.stuck > 0 && (
        <ol className="fixes">
          {fix.fixes
            .filter(f => f.stuck < fix.now.stuck || f.gives < fix.now.gives)
            .slice(0, 5)
            .map(f => (
              <li key={f.kind === 'trade' ? f.up : `floor${f.floor}`}>
                <b>{f.kind === 'trade' ? t.any.trade(kindName(t, s.room.get(f.up)!.kind), f.up, f.down) : t.any.lift(t.floor(f.floor))}</b>
                <span>
                  {t.any.gain(f.clear, all?.length ?? 0)}; {t.any.moves(fix.now.gives, f.gives)}
                </span>
              </li>
            ))}
        </ol>
      )}
    </div>
  )
}
