import { run, type Job } from './jobs.ts'

/** The planning runs here, away from the page, so that a big school never freezes the screen. */
self.onmessage = (e: MessageEvent<{ id: number; job: Job }>) => {
  const { id, job } = e.data
  try {
    self.postMessage({ id, ok: run(job) })
  } catch (error) {
    self.postMessage({ id, error: String(error) })
  }
}
