import type { Fix, Score } from '../core/fix.ts'
import type { Ready } from '../core/ready.ts'
import type { Job, Planned } from '../jobs.ts'

type Answer<J extends Job> = J extends { do: 'plan' } ? Planned : J extends { do: 'any' } ? Ready[] : { now: Score; fixes: Fix[] }

/** null when the browser won't start one. */
let worker: Worker | null | undefined
let last = 0
const waiting = new Map<number, { job: Job; yes: (x: never) => void; no: (e: Error) => void }>()

function start(): Worker | null {
  try {
    const w = new Worker(new URL('../worker.ts', import.meta.url), { type: 'module' })
    w.onmessage = e => {
      const asked = waiting.get(e.data.id)
      waiting.delete(e.data.id)
      if ('error' in e.data) asked?.no(new Error(e.data.error))
      else asked?.yes(e.data.ok as never)
    }
    // It could not be loaded: whatever was asked so far is answered here instead.
    w.onerror = () => {
      worker = null
      const all = [...waiting.values()]
      waiting.clear()
      for (const { job, yes, no } of all) here(job).then(yes as (x: unknown) => void, no)
    }
    return w
  } catch {
    return null
  }
}
/** The same work without a worker. A big school may freeze the page for a moment. */
const here = async (job: Job) => (await import('../jobs.ts')).run(job)

/** Hands a question to the worker and waits for the answer. */
export function work<J extends Job>(job: J): Promise<Answer<J>> {
  if (worker === undefined) worker = start()
  if (!worker) return here(job) as Promise<Answer<J>>
  const id = ++last
  return new Promise((yes, no) => {
    waiting.set(id, { job, yes, no })
    worker!.postMessage({ id, job })
  })
}
