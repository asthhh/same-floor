import { useEffect, useRef, useState } from 'react'
import type { Model } from '../model/model.ts'
import { LANGUAGES, WordsContext, firstLanguage, type Words } from '../words/index.ts'
import { Any } from './Any.tsx'
import { Band } from './Band.tsx'
import { Changes } from './Changes.tsx'
import { How } from './How.tsx'
import { NotePage } from './NotePage.tsx'
import { Own } from './Own.tsx'
import { Stage } from './Stage.tsx'
import { Start } from './Start.tsx'
import { Tell } from './Tell.tsx'
import { SchoolContext, useSchoolState, type Moment, type SchoolState } from './school.ts'

const useHash = () => {
  const [hash, setHash] = useState(() => location.hash.replace(/^#\/?/, ''))
  useEffect(() => {
    const on = () => setHash(location.hash.replace(/^#\/?/, ''))
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])
  return hash
}

/** The moment that shows the trouble best: a lesson downstairs, and then the bell for one upstairs. */
function telling(s: SchoolState): Moment {
  const up = (id: string | null) => id !== null && s.room.get(id)?.stepFree === false
  const at = (day: number, period: number) => s.mine.find(l => l.day === day && period >= l.period && period < l.period + l.span)
  let first: Moment | null = null
  for (let day = 0; day < s.school.days.length; day++) {
    for (let period = 0; period < s.school.periods; period++) {
      const now = at(day, period)
      if (!now || !up(now.room)) continue
      first ??= { day, period }
      const before = at(day, period - 1)
      if (before && !up(before.room)) return { day, period }
    }
  }
  return first ?? { day: 0, period: 0 }
}

const NAV = [
  ['', 'building'],
  ['changes', 'changes'],
  ['any', 'any'],
  ['school', 'school'],
  ['how', 'how'],
] as const

export function App() {
  const [t, setT] = useState<Words>(firstLanguage)
  const s = useSchoolState()
  const hash = useHash()
  const [route, ...rest] = hash.split('/')
  const model = useRef<Model | null>(null)
  const [playing, setPlaying] = useState(false)
  const [asTable, setAsTable] = useState(false)
  const main = useRef<HTMLElement>(null)

  useEffect(() => {
    document.documentElement.lang = t.code
    try {
      localStorage.setItem('language', t.code)
    } catch {
      // Fine, the choice lasts until the page is closed.
    }
  }, [t])

  // Start one lesson early and let the bell ring by itself: that is the whole problem in one move.
  const { go, moment } = s
  const seen = useRef<object | null>(null)
  const bell = useRef(0)
  useEffect(() => {
    if (!s.ready || seen.current === s.wishes.who) return
    const again = seen.current !== null
    seen.current = s.wishes.who
    clearTimeout(bell.current)
    const m = telling(s)
    if (again || matchMedia('(prefers-reduced-motion: reduce)').matches) return go(m.day, m.period)
    go(m.day, m.period - 1)
    bell.current = window.setTimeout(() => go(m.day, m.period), 2600)
  }, [s, go])

  useEffect(() => {
    if (!playing) return
    const last = s.school.periods - 1
    const id = setTimeout(() => (moment.period >= last ? setPlaying(false) : go(moment.day, moment.period + 1)), 4000)
    return () => clearTimeout(id)
  }, [playing, moment, go, s.school.periods])

  const play = () => {
    if (!playing && moment.period >= s.school.periods - 1) go(moment.day, 0)
    setPlaying(!playing)
  }

  useEffect(() => {
    main.current?.scrollTo(0, 0)
    window.scrollTo(0, 0)
  }, [route])

  const page = route === 'school' ? <Own /> : route === 'how' ? <How /> : route === 'note' ? <NotePage code={rest.join('/')} /> : null
  const panel = route === 'changes' ? <Changes /> : route === 'tell' ? <Tell /> : route === 'any' ? <Any /> : <Start />

  return (
    <WordsContext value={t}>
      <SchoolContext value={s}>
        <a className="skip" href="#main" onClick={e => (e.preventDefault(), main.current?.focus())}>
          {t.skip}
        </a>
        <div className="app" data-page={page ? 'full' : 'split'}>
          <header>
            <a className="brand" href="#/">
              <svg viewBox="0 0 34 34" width="34" height="34" aria-hidden>
                <rect width="34" height="34" rx="6" fill="var(--plate)" />
                <path d="M7 24.5h20M7 24.5v-4h5.5v-4.5H18V11h9" fill="none" stroke="#fff" strokeOpacity=".45" strokeWidth="2.4" />
                <path d="M7 24.5h20" stroke="var(--yellow)" strokeWidth="3.6" />
              </svg>
              Same Floor
            </a>
            {route !== 'note' && (
              <nav>
                {NAV.map(([to, name]) => (
                  <a key={to} href={`#/${to}`} aria-current={(route || '') === to || (to === 'changes' && route === 'tell') ? 'page' : undefined}>
                    {t.nav[name]}
                  </a>
                ))}
              </nav>
            )}
            <label className="language">
              <span className="unseen">{t.language}</span>
              <select value={t.code} onChange={e => setT(LANGUAGES.find(l => l.code === e.target.value)!)}>
                {LANGUAGES.map(l => (
                  <option key={l.code} value={l.code} lang={l.code}>
                    {l.name}
                  </option>
                ))}
              </select>
            </label>
          </header>
          {page ? (
            <main id="main" ref={main} tabIndex={-1}>
              {page}
            </main>
          ) : (
            <>
              <main id="main" ref={main} tabIndex={-1}>
                {s.ready && panel}
              </main>
              <Stage model={model} asTable={asTable} />
              <Band playing={playing} onPlay={play} asTable={asTable} onTable={() => setAsTable(!asTable)} />
            </>
          )}
        </div>
      </SchoolContext>
    </WordsContext>
  )
}
