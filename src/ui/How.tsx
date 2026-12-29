import real from '../../docs/real-schools.json'
import { useWords } from '../words/index.ts'
import { Cases } from './Cases.tsx'

const SOURCES = [
  ['Advocates for Children of New York: only about a third of New York City public schools are fully accessible', 'https://advocatesforchildren.org/policy-resource/arise-calls-for-increased-investments-in-school-accessibility-2026/'],
  ['Human Rights Watch, 2019: schools in Kazakhstan without elevators, where students are carried up the stairs', 'https://www.hrw.org/ru/report/2019/03/14/327863'],
  ['28 CFR 35.150, existing facilities', 'https://www.law.cornell.edu/cfr/text/28/35.150'],
  ['XHSTT, a research archive of timetabling problems from real schools (Post, Kingston and others)', 'https://www.utwente.nl/en/eemcs/dmmp/hstt/'],
  ['HiGHS, the optimiser used to check the answers', 'https://highs.dev/'],
]

/** What the program does, how it was checked and what it can't know. */
export function How() {
  const t = useWords()
  const o = real.total
  const whole = (x: number) => String(Math.round(x))
  return (
    <div className="page how">
      <h1>{t.how.title}</h1>
      <section>
        <h2>{t.how.asks}</h2>
        <p>{t.how.asksText}</p>
        <Cases />
      </section>
      <section>
        <h2>{t.how.search}</h2>
        <p>{t.how.searchText}</p>
      </section>
      <section>
        <h2>{t.how.proof}</h2>
        <p>{t.how.proofText}</p>
      </section>
      <section>
        <h2>{t.how.real}</h2>
        <p>
          {t.how.realText({
            timetables: o.timetables,
            schools: 12,
            countries: o.countries,
            people: new Intl.NumberFormat(t.code).format(o.people),
            down: whole(o.downPercent),
            free: whole(o.freePercent),
            clear: whole(o.clearWeekPercent),
          })}
        </p>
        <p className="small">{t.how.realNote}</p>
      </section>
      <section>
        <h2>{t.how.limits}</h2>
        <ul>
          {t.how.limitsList.map(x => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      </section>
      <section>
        <h2>{t.how.private}</h2>
        <p>{t.how.privateText}</p>
      </section>
      <section>
        <h2>{t.how.law}</h2>
        <p>{t.how.lawText}</p>
      </section>
      <section>
        <h2>{t.how.sources}</h2>
        <ul>
          {SOURCES.map(([name, url]) => (
            <li key={url}>
              <a href={url} lang="en">
                {name}
              </a>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
