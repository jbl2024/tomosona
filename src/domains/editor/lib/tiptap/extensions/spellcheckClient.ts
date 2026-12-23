/** One lazy worker per window. Requests from different editors share dictionaries. */
import type { SpellcheckJob } from './spellcheckEngine'

type Pending = { resolve: (words: string[]) => void; reject: (error: Error) => void }
const pending = new Map<number, Pending>()
let worker: Worker | undefined
let unavailable = false
let serial = 0

function disableWorker() {
  unavailable = true
  worker?.terminate()
  worker = undefined
  for (const request of pending.values()) request.reject(new Error('Spelling worker unavailable'))
  pending.clear()
}

function getWorker() {
  if (worker) return worker
  const instance = new Worker(new URL('./spellcheck.worker.ts', import.meta.url), { type: 'module' })
  instance.onmessage = ({ data }: MessageEvent<{ id: number; words?: string[] }>) => {
    const request = pending.get(data.id)
    if (!request) return
    pending.delete(data.id)
    if (data.words) request.resolve(data.words)
    else request.reject(new Error('Could not load spelling dictionary'))
  }
  instance.onerror = disableWorker
  instance.onmessageerror = disableWorker
  worker = instance
  return instance
}

/** Checks a batch or suggests corrections, with a lazy fallback for webviews without workers. */
export async function requestSpellcheck(job: SpellcheckJob): Promise<string[]> {
  if (!unavailable && typeof Worker !== 'undefined') {
    try {
      const instance = getWorker()
      return await new Promise<string[]>((resolve, reject) => {
        const id = ++serial
        pending.set(id, { resolve, reject })
        instance.postMessage({ id, job })
      })
    } catch {
      disableWorker()
    }
  }
  const { runSpellcheck } = await import('./spellcheckEngine')
  return runSpellcheck(job)
}
