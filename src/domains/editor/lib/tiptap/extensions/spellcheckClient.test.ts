import { afterEach, describe, expect, it, vi } from 'vitest'

class FakeWorker {
  static instances: FakeWorker[] = []
  onmessage!: (event: { data: { id: number; words: string[] } }) => void
  onerror!: () => void
  postMessage = vi.fn()
  terminate = vi.fn()

  constructor() { FakeWorker.instances.push(this) }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
  FakeWorker.instances = []
})

describe('spellcheck worker client', () => {
  it('creates a single worker on demand and routes out-of-order replies by request', async () => {
    vi.stubGlobal('Worker', FakeWorker)
    const { requestSpellcheck } = await import('./spellcheckClient')
    expect(FakeWorker.instances).toHaveLength(0)
    const check = requestSpellcheck({ type: 'check', language: 'fr', words: ['bonjour', 'zzzx'] })
    const suggest = requestSpellcheck({ type: 'suggest', language: 'en', word: 'wrld' })
    expect(FakeWorker.instances).toHaveLength(1)
    const worker = FakeWorker.instances[0]
    const [[first], [second]] = worker.postMessage.mock.calls
    expect(first.job.language).toBe('fr')
    worker.onmessage({ data: { id: second.id, words: ['world'] } })
    worker.onmessage({ data: { id: first.id, words: ['zzzx'] } })
    expect(await check).toEqual(['zzzx'])
    expect(await suggest).toEqual(['world'])
  })

  it('settles outstanding jobs with the lazy local engine if the worker cannot start', async () => {
    vi.stubGlobal('Worker', FakeWorker)
    const { requestSpellcheck } = await import('./spellcheckClient')
    const result = requestSpellcheck({ type: 'check', language: 'en', words: ['hello', 'wrld'] })
    const worker = FakeWorker.instances[0]
    worker.onerror()
    expect(await result).toEqual(['wrld'])
    expect(worker.terminate).toHaveBeenCalledOnce()
  })
})
