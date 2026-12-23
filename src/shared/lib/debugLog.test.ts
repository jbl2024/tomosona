import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// We need to test both DEV=true and DEV=false branches. Since import.meta.env.DEV
// is a compile-time constant in Vite, we use vi.stubEnv to override it per test.
describe('debugLog', () => {
  beforeEach(() => {
    vi.spyOn(console, 'info').mockImplementation(() => {})
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
  })

  it('logs info in dev mode', async () => {
    vi.stubEnv('DEV', true)
    const { debugLog } = await import('./debugLog')
    debugLog.info('[test] hello', { key: 1 })
    expect(console.info).toHaveBeenCalledWith('[test] hello', { key: 1 })
  })

  it('logs warn in dev mode', async () => {
    vi.stubEnv('DEV', true)
    const { debugLog } = await import('./debugLog')
    debugLog.warn('[test] warning')
    expect(console.warn).toHaveBeenCalledWith('[test] warning')
  })

  it('is silent in production mode (DEV=false)', async () => {
    vi.stubEnv('DEV', false)
    // Re-import with DEV=false so the module evaluates with production flag.
    vi.resetModules()
    const { debugLog } = await import('./debugLog')
    debugLog.info('[test] should not appear')
    debugLog.warn('[test] should not appear either')
    expect(console.info).not.toHaveBeenCalled()
    expect(console.warn).not.toHaveBeenCalled()
  })

  it('passes multiple args through in dev mode', async () => {
    vi.stubEnv('DEV', true)
    const { debugLog } = await import('./debugLog')
    debugLog.info('[test] multi', 'a', 'b', 42)
    expect(console.info).toHaveBeenCalledWith('[test] multi', 'a', 'b', 42)
  })
})
