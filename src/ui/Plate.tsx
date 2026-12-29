import { useWords } from '../words/index.ts'

/** The enamel number plate on a door. */
export function Plate({ room, tone, big }: { room: string; tone?: 'left' | 'mine' | 'gave'; big?: boolean }) {
  const t = useWords()
  return (
    <span className="plate" data-tone={tone} data-big={big || undefined}>
      <span className="unseen">{t.plate(room)}</span>
      <span aria-hidden>{room}</span>
    </span>
  )
}

/** From one door to another. */
export function Swap({ from, to, tone }: { from: string; to: string; tone: 'mine' | 'gave' }) {
  return (
    <span className="swap">
      <Plate room={from} tone="left" />
      <svg viewBox="0 0 24 12" width="24" height="12" aria-hidden>
        <path d="M1 6h20M16 1l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <Plate room={to} tone={tone} />
    </span>
  )
}
