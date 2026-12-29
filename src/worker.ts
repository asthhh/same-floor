import { Board } from './core/board.ts'
import { check } from './core/check.ts'
import { whatToFix } from './core/fix.ts'
import { ready } from './core/ready.ts'
import type { Ask, Person, School } from './core/types.ts'
import { makePlan } from './core/week.ts'
import { why } from './core/why.ts'

/** The planning runs here, away from the page, so that a big school never freezes the screen. */
export type Job = { do: 'plan'; school: School; ask: Ask } | { do: 'any'; school: School; people: Person[] } | { do: 'fix'; school: School; people: Person[] }

const run = (job: Job) => {
  if (job.do === 'any') return ready(job.school, job.people)
  if (job.do === 'fix') return whatToFix(job.school, job.people)
  const board = new Board(job.school)
  const plan = makePlan(job.school, job.ask, board)
  const wrong = check(job.school, job.ask, plan)
  if (wrong.length) throw new Error(wrong[0])
  return { plan, reasons: plan.hours.map(h => why(board, job.ask, plan, h)) }
}
export type Planned = { plan: ReturnType<typeof makePlan>; reasons: ReturnType<typeof why>[] }

self.onmessage = (e: MessageEvent<{ id: number; job: Job }>) => {
  const { id, job } = e.data
  try {
    self.postMessage({ id, ok: run(job) })
  } catch (error) {
    self.postMessage({ id, error: String(error) })
  }
}
