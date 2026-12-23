import { effectScope, nextTick } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useAppShellQuickOpen } from './useAppShellQuickOpen'

const scopes: ReturnType<typeof effectScope>[] = []
afterEach(() => { for (const scope of scopes.splice(0)) scope.stop() })

function harness() {
  const options = {
    rememberFocusBeforeModalOpen: vi.fn(), restoreFocusAfterModalClose: vi.fn(),
    resetQuickOpenState: vi.fn(), ensureAllFilesLoaded: vi.fn(async () => {}),
    hasAllFilesLoaded: vi.fn(() => false), focusQuickOpenInput: vi.fn(), scrollQuickOpenActiveItemIntoView: vi.fn()
  }
  const scope = effectScope()
  scopes.push(scope)
  const api = scope.run(() => useAppShellQuickOpen(options))!
  options.resetQuickOpenState.mockImplementation((query: string) => {
    api.quickOpenQuery.value = query
    api.quickOpenActiveIndex.value = 0
  })
  return { ...api, options }
}

describe('useAppShellQuickOpen', () => {
  it('opens immediately, loads missing files and focuses only after loading', async () => {
    const h = harness()
    let finish!: () => void
    h.options.ensureAllFilesLoaded.mockReturnValue(new Promise<void>((resolve) => { finish = resolve }))
    const opening = h.openQuickOpen('query')
    expect(h.quickOpenVisible.value).toBe(true)
    expect(h.quickOpenQuery.value).toBe('query')
    expect(h.options.rememberFocusBeforeModalOpen).toHaveBeenCalledOnce()
    expect(h.options.focusQuickOpenInput).not.toHaveBeenCalled()
    finish()
    await opening
    expect(h.options.focusQuickOpenInput).toHaveBeenCalledOnce()
  })

  it('reuses loaded files and resets query/selection on close without stealing focus when requested', async () => {
    const h = harness()
    h.options.hasAllFilesLoaded.mockReturnValue(true)
    await h.openQuickOpen('old')
    expect(h.options.ensureAllFilesLoaded).not.toHaveBeenCalled()
    h.quickOpenActiveIndex.value = 2
    h.closeQuickOpen(false)
    await nextTick()
    expect(h.quickOpenVisible.value).toBe(false)
    expect(h.quickOpenQuery.value).toBe('')
    expect(h.quickOpenActiveIndex.value).toBe(0)
    expect(h.options.restoreFocusAfterModalClose).not.toHaveBeenCalled()
    h.closeQuickOpen()
    await nextTick()
    expect(h.options.restoreFocusAfterModalClose).toHaveBeenCalledOnce()
  })

  it('resets selection and scrolls the active result when the query changes', async () => {
    const h = harness()
    h.quickOpenActiveIndex.value = 2
    await nextTick()
    h.quickOpenQuery.value = 'changed'
    await nextTick()
    expect(h.quickOpenActiveIndex.value).toBe(0)
    expect(h.options.scrollQuickOpenActiveItemIntoView).toHaveBeenCalled()
  })

  it('propagates a loading failure and does not focus an unfinished palette', async () => {
    const h = harness()
    h.options.ensureAllFilesLoaded.mockRejectedValue(new Error('Unavailable'))
    await expect(h.openQuickOpen()).rejects.toThrow('Unavailable')
    expect(h.quickOpenVisible.value).toBe(true)
    expect(h.options.focusQuickOpenInput).not.toHaveBeenCalled()
  })
})
