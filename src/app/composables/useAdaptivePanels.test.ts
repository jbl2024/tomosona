import { createApp, nextTick, ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useAdaptivePanels } from './useAdaptivePanels'

const initialWidth = window.innerWidth
function resize(width: number) {
  window.innerWidth = width
  window.dispatchEvent(new Event('resize'))
}

function mount(width: number) {
  resize(width)
  const options = {
    sidebarVisible: ref(true), rightPaneVisible: ref(true), setSidebarMode: vi.fn(),
    leftPaneWidth: ref(290), rightPaneWidth: ref(300), paneCount: ref(1)
  }
  let panels!: ReturnType<typeof useAdaptivePanels>
  const app = createApp({ setup() {
    panels = useAdaptivePanels(options)
    return () => null
  } })
  app.mount(document.createElement('div'))
  return { app, panels, options }
}

describe('adaptive workspace panels', () => {
  afterEach(() => resize(initialWidth))

  it('restores dock preferences after resize and split without resizing the editor for overlays', async () => {
    const { app, panels, options } = mount(1280)
    expect(panels.rightPaneVisible.value).toBe(true)
    expect(panels.resizeLimit('left')).toBe(392)
    expect(panels.resizeLimit('right')).toBe(402)
    resize(860)
    expect(panels.sidebarVisible.value).toBe(false)
    expect(panels.rightPaneVisible.value).toBe(false)
    panels.toggleRightPane()
    expect(panels.temporary.value).toBe('right')
    panels.togglePin()
    expect(panels.temporary.value).toBe('right')
    panels.setSidebarMode('search')
    expect(panels.temporary.value).toBe('left')
    expect(panels.rightPaneVisible.value).toBe(false)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(panels.temporary.value).toBeNull()
    resize(1280)
    await nextTick()
    expect(panels.sidebarVisible.value).toBe(true)
    expect(panels.rightPaneVisible.value).toBe(true)
    options.paneCount.value = 2
    expect(panels.rightPaneVisible.value).toBe(false)
    options.paneCount.value = 1
    expect(panels.rightPaneVisible.value).toBe(true)
    app.unmount()
  })

  it('respects manual unpinning, outside dismissal and explicit repinning', () => {
    const { app, panels } = mount(1320)
    panels.togglePin()
    expect(panels.temporary.value).toBe('right')
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    resize(860)
    resize(1320)
    expect(panels.rightPaneVisible.value).toBe(false)
    panels.toggleRightPane()
    panels.togglePin()
    expect(panels.rightPaneVisible.value).toBe(true)
    expect(panels.temporary.value).toBeNull()
    app.unmount()
  })
})
