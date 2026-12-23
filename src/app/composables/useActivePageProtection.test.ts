import { createApp, defineComponent, h, nextTick, ref, type App } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { pageProtectionStatus, type PageProtectionStatus } from '../../shared/api/pageProtectionApi'
import { useActivePageProtection } from './useActivePageProtection'

vi.mock('../../shared/api/pageProtectionApi', () => ({ pageProtectionStatus: vi.fn() }))
const readStatus = vi.mocked(pageProtectionStatus)
const apps: App[] = []

function harness(path = '') {
  const activeFilePath = ref(path)
  let state!: ReturnType<typeof useActivePageProtection>
  const app = createApp(defineComponent({
    setup() {
      state = useActivePageProtection(activeFilePath, (value) => value.endsWith('.md'))
      return () => h('div')
    }
  }))
  apps.push(app)
  app.mount(document.createElement('div'))
  return { ...state, activeFilePath, unmount: () => { app.unmount(); apps.splice(apps.indexOf(app), 1) } }
}

function deferredStatus() {
  let resolve!: (value: PageProtectionStatus[]) => void
  let reject!: (error: Error) => void
  const promise = new Promise<PageProtectionStatus[]>((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}

beforeEach(() => {
  readStatus.mockReset()
  readStatus.mockImplementation(async (paths) => paths.map((path) => ({ path, isProtected: false, isLocked: false })))
})
afterEach(() => {
  for (const app of apps.splice(0)) app.unmount()
  vi.restoreAllMocks()
})

describe('useActivePageProtection', () => {
  it('does not request protection for an empty path or a non-markdown document', () => {
    const state = harness()
    state.activeFilePath.value = '/vault/image.png'
    expect(readStatus).not.toHaveBeenCalled()
    expect(state.activeProtection.value).toEqual({ isProtected: false, isLocked: false })
  })

  it('locks the pending badge synchronously and applies the returned protection status', async () => {
    const pending = deferredStatus()
    readStatus.mockReturnValueOnce(pending.promise)
    const state = harness('/vault/a.md')
    expect(state.activeProtection.value).toEqual({ isProtected: false, isLocked: true })
    expect(readStatus).toHaveBeenCalledWith(['/vault/a.md'])
    pending.resolve([{ path: '/vault/a.md', isProtected: true, isLocked: false }])
    await vi.waitFor(() => expect(state.activeProtection.value).toEqual({ path: '/vault/a.md', isProtected: true, isLocked: false }))
  })

  it('fails closed when the active page status cannot be read', async () => {
    readStatus.mockRejectedValueOnce(new Error('Unavailable'))
    const state = harness('/vault/a.md')
    await nextTick()
    expect(state.activeProtection.value).toEqual({ isProtected: false, isLocked: true })
  })

  it.each(['resolve', 'reject'] as const)('ignores a stale %s after switching documents', async (outcome) => {
    const pending = deferredStatus()
    readStatus.mockReturnValueOnce(pending.promise)
    const state = harness('/vault/a.md')
    state.activeFilePath.value = '/vault/b.md'
    await vi.waitFor(() => expect(state.activeProtection.value).toEqual({ path: '/vault/b.md', isProtected: false, isLocked: false }))
    if (outcome === 'resolve') pending.resolve([{ path: '/vault/a.md', isProtected: true, isLocked: true }])
    else pending.reject(new Error('Stale failure'))
    await nextTick()
    expect(state.activeProtection.value).toEqual({ path: '/vault/b.md', isProtected: false, isLocked: false })
  })

  it('clears protection when closing the document while a lookup is pending', async () => {
    const pending = deferredStatus()
    readStatus.mockReturnValueOnce(pending.promise)
    const state = harness('/vault/a.md')
    state.activeFilePath.value = ''
    pending.resolve([{ path: '/vault/a.md', isProtected: true, isLocked: true }])
    await nextTick()
    expect(state.activeProtection.value).toEqual({ isProtected: false, isLocked: false })
  })

  it('refreshes for protection-change events and removes the listener on unmount', async () => {
    const state = harness('/vault/a.md')
    await nextTick()
    readStatus.mockClear()
    readStatus.mockResolvedValueOnce([{ path: '/vault/a.md', isProtected: true, isLocked: true }])
    window.dispatchEvent(new Event('page-protection-changed'))
    await nextTick()
    expect(readStatus).toHaveBeenCalledOnce()
    expect(state.activeProtection.value).toEqual({ path: '/vault/a.md', isProtected: true, isLocked: true })
    state.unmount()
    readStatus.mockClear()
    window.dispatchEvent(new Event('page-protection-changed'))
    expect(readStatus).not.toHaveBeenCalled()
  })
})
