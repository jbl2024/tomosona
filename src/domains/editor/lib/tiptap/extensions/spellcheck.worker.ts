/** Isolates dictionary parsing, validation and suggestions from the UI thread. */
import { runSpellcheck, type SpellcheckJob } from './spellcheckEngine'

self.onmessage = async ({ data }: MessageEvent<{ id: number; job: SpellcheckJob }>) => {
  const { id, job } = data
  try {
    self.postMessage({ id, words: await runSpellcheck(job) })
  } catch {
    self.postMessage({ id, failed: true })
  }
}
