import { useWords } from '../words/index.ts'

type Box = { x: number; y: number; room: string; cls?: string; screens?: boolean }
type Arrow = { from: [number, number]; to: [number, number]; mine?: boolean }

const UP = 12
const DOWN = 100
const W = 76
const H = 42

/** The smallest school that shows each case: one room upstairs, two downstairs. */
const CASES: { boxes: Box[]; arrows: Arrow[] }[] = [
  {
    boxes: [{ x: 82, y: UP, room: '201', cls: '9B' }, { x: 14, y: DOWN, room: '101', cls: '5A' }, { x: 150, y: DOWN, room: '102' }],
    arrows: [{ from: [134, 57], to: [200, 95], mine: true }],
  },
  {
    boxes: [{ x: 82, y: UP, room: '201', cls: '9B' }, { x: 14, y: DOWN, room: '101', cls: '5A' }, { x: 150, y: DOWN, room: '102', cls: '6C' }],
    arrows: [{ from: [100, 57], to: [61, 95], mine: true }, { from: [82, 95], to: [121, 57] }],
  },
  {
    boxes: [{ x: 82, y: UP, room: '209', cls: '9B', screens: true }, { x: 14, y: DOWN, room: '108', cls: '7A', screens: true }, { x: 150, y: DOWN, room: '103', cls: '5B' }],
    arrows: [{ from: [102, 57], to: [63, 95], mine: true }, { from: [94, 122], to: [146, 122] }, { from: [200, 95], to: [146, 57] }],
  },
]

/** What one, two and three changes look like. */
export function Cases() {
  const t = useWords()
  return (
    <ol className="cases">
      {CASES.map(({ boxes, arrows }, i) => (
        <li key={i}>
          <svg viewBox="0 0 240 150" aria-hidden>
            <path d="M6 57h228M6 145h228" className="slab" />
            {boxes.map(b => (
              <g key={b.room} data-mine={b.cls === '9B' || undefined} data-empty={!b.cls || undefined}>
                <rect x={b.x} y={b.y} width={W} height={H + 3} />
                {b.screens && <path d={`M${b.x + 52} ${b.y + 25}h14v9h-14zM${b.x + 59} ${b.y + 34}v4M${b.x + 55} ${b.y + 38.5}h8`} className="screen" />}
                <rect x={b.x + 5} y={b.y - 7} width="30" height="15" rx="2" className="door" />
                <text x={b.x + 20} y={b.y + 4.8} className="number">
                  {b.room}
                </text>
                {b.cls && (
                  <text x={b.x + (b.screens ? 29 : 38)} y={b.y + 34} className="cls">
                    {b.cls}
                  </text>
                )}
              </g>
            ))}
            {arrows.map((a, k) => (
              <Way key={k} {...a} />
            ))}
          </svg>
          <h3>
            {t.how.cases[i][0]} <span>{t.how.changes(i + 1)}</span>
          </h3>
          <p>{t.how.cases[i][1]}</p>
        </li>
      ))}
    </ol>
  )
}

function Way({ from: [x1, y1], to: [x2, y2], mine }: Arrow) {
  const a = Math.atan2(y2 - y1, x2 - x1)
  const wing = (turn: number) => `${x2 - 9 * Math.cos(a + turn)} ${y2 - 9 * Math.sin(a + turn)}`
  return <path className="way" data-mine={mine || undefined} d={`M${x1} ${y1}L${x2} ${y2}M${wing(0.55)}L${x2} ${y2}L${wing(-0.55)}`} />
}
