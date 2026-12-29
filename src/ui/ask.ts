import type { Fix, Score } from '../core/fix.ts'
import type { Ready } from '../core/ready.ts'
import type { Job, Planned } from '../worker.ts'

type Answer<J extends Job> = J extends { do: 'plan' } ? Planned : J extends { do: 'any' } ? Ready[] : { now: Score; fixes: Fix[] }

let worker: Worker | null = null
let last = 0
const waiting = new Map<number, { yes: (x: never) => void; no: (e: Error) => void }>()

/** Hands a question to the worker and waits for the answer. */
export function work<J extends Job>(job: J): Promise<Answer<J>> {
  if (!worker) {
    worker = new Worker(new URL('../worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = e => {
      const w = waiting.get(e.data.id)
      waiting.delete(e.data.id)
      if ('error' in e.data) w?.no(new Error(e.data.error))
      else w?.yes(e.data.ok as never)
    }
  }
  const id = ++last
  return new Promise((yes, no) => {
    waiting.set(id, { yes, no })
    worker!.postMessage({ id, job })
  })
}
