import { effectScope, ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { EditorPaneGridExposed } from '../components/panes/EditorPaneGrid.vue'
import { useAppShellChromeRuntime } from './useAppShellChromeRuntime'

function harness() {
  const options = {
    editorRef: ref<EditorPaneGridExposed | null>(null),
    editorZoom: ref(1),
    closeHistoryMenu: vi.fn(),
    openDesignSystemDebugModal: vi.fn(),
    showDebugTools: false,
    syncEditorZoom: vi.fn((_getZoom?: () => number) => {})
  }
  return { ...useAppShellChromeRuntime(options), options }
}

describe('useAppShellChromeRuntime', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('limits dragging so the splitter stays available', () => {
    const h = harness()
    h.beginResize('right', new MouseEvent('mousedown', { clientX: 500 }), 350)
    h.onPointerMove(new MouseEvent('mousemove', { clientX: 300 }))
    expect(h.rightPaneWidth.value).toBe(350)
    h.onPointerMove(new MouseEvent('mousemove', { clientX: 510 }))
    expect(h.rightPaneWidth.value).toBe(290)
  })

  it('owns independent overflow state and refreshes zoom only when opening', () => {
    const h = harness()
    const other = harness()
    h.toggleOverflowMenu()
    expect(h.overflowMenuOpen.value).toBe(true)
    expect(other.overflowMenuOpen.value).toBe(false)
    expect(h.options.closeHistoryMenu).toHaveBeenCalledOnce()
    expect(h.options.syncEditorZoom).toHaveBeenCalledOnce()
    expect(h.options.closeHistoryMenu.mock.invocationCallOrder[0]).toBeLessThan(h.options.syncEditorZoom.mock.invocationCallOrder[0]!)
    h.toggleOverflowMenu()
    expect(h.overflowMenuOpen.value).toBe(false)
    expect(h.options.closeHistoryMenu).toHaveBeenCalledTimes(2)
    expect(h.options.syncEditorZoom).toHaveBeenCalledOnce()
    h.toggleOverflowMenu()
    h.closeOverflowMenu()
    h.closeOverflowMenu()
    expect(h.overflowMenuOpen.value).toBe(false)
    expect(h.options.syncEditorZoom).toHaveBeenCalledTimes(2)
  })

  it('leaves overflow open when debug tools are disabled and closes it before opening the debug modal', () => {
    const h = harness()
    h.toggleOverflowMenu()
    h.openDesignSystemDebugFromOverflow()
    expect(h.overflowMenuOpen.value).toBe(true)
    expect(h.options.openDesignSystemDebugModal).not.toHaveBeenCalled()
    h.options.showDebugTools = true
    h.options.openDesignSystemDebugModal.mockImplementation(() => expect(h.overflowMenuOpen.value).toBe(false))
    h.openDesignSystemDebugFromOverflow()
    expect(h.options.openDesignSystemDebugModal).toHaveBeenCalledOnce()
  })

  it('falls back to zoom synchronization without an editor and resets to 100 percent', () => {
    const h = harness()
    h.zoomInFromOverflow()
    h.zoomOutFromOverflow()
    expect(h.options.syncEditorZoom).toHaveBeenCalledTimes(2)
    h.resetZoomFromOverflow()
    expect(h.options.syncEditorZoom.mock.calls[2]?.[0]?.()).toBe(1)
  })

  it.each([NaN, Infinity, -Infinity])('falls back when the editor returns %s', (value) => {
    const h = harness()
    h.options.editorRef.value = {
      zoomIn: () => value, zoomOut: () => value, resetZoom: () => value
    } as unknown as EditorPaneGridExposed
    h.zoomInFromOverflow()
    h.zoomOutFromOverflow()
    expect(h.options.editorZoom.value).toBe(1)
    expect(h.options.syncEditorZoom).toHaveBeenCalledTimes(2)
    h.resetZoomFromOverflow()
    expect(h.options.syncEditorZoom.mock.calls[2]?.[0]?.()).toBe(1)
  })

  it.each([[0.1, 0.8], [2, 1.6]])('clamps the editor zoom %s to %s', (value, expected) => {
    const h = harness()
    h.options.editorRef.value = { zoomIn: () => value, zoomOut: () => value } as unknown as EditorPaneGridExposed
    h.zoomInFromOverflow()
    expect(h.options.editorZoom.value).toBe(expected)
    h.zoomOutFromOverflow()
    expect(h.options.editorZoom.value).toBe(expected)
    expect(h.options.syncEditorZoom).not.toHaveBeenCalled()
  })

  it('handles resize, overflow, and zoom chrome controls', () => {
    const editorRef = ref<EditorPaneGridExposed | null>(null)
    editorRef.value = {
      zoomIn: vi.fn(() => 1.4),
      zoomOut: vi.fn(() => 0.9),
      resetZoom: vi.fn(() => 1.1)
    } as unknown as EditorPaneGridExposed
    const editorZoom = ref(1)
    const closeHistoryMenu = vi.fn()
    const openDesignSystemDebugModal = vi.fn()
    const syncEditorZoom = vi.fn()

    const scope = effectScope()
    const api = scope.run(() => useAppShellChromeRuntime({
      editorRef,
      editorZoom,
      closeHistoryMenu,
      openDesignSystemDebugModal,
      showDebugTools: true,
      syncEditorZoom
    }))
    if (!api) throw new Error('Expected chrome runtime api')
    const { overflowMenuOpen } = api

    api.beginResize('left', new MouseEvent('mousedown', { clientX: 120, bubbles: true }))
    expect(api.resizeState.value).toMatchObject({ side: 'left', startX: 120, startWidth: 290 })
    api.onPointerMove(new MouseEvent('mousemove', { clientX: 160, bubbles: true }))
    expect(api.leftPaneWidth.value).toBe(330)
    api.stopResize()
    expect(api.resizeState.value).toBeNull()

    api.toggleOverflowMenu()
    expect(closeHistoryMenu).toHaveBeenCalledTimes(1)
    expect(syncEditorZoom).toHaveBeenCalledTimes(1)
    expect(overflowMenuOpen.value).toBe(true)

    api.zoomInFromOverflow()
    expect(editorRef.value.zoomIn).toHaveBeenCalled()
    expect(editorZoom.value).toBe(1.4)

    api.zoomOutFromOverflow()
    expect(editorRef.value.zoomOut).toHaveBeenCalled()
    expect(editorZoom.value).toBe(0.9)

    api.resetZoomFromOverflow()
    expect(editorRef.value.resetZoom).toHaveBeenCalled()
    expect(syncEditorZoom).toHaveBeenCalledTimes(2)

    api.openDesignSystemDebugFromOverflow()
    expect(overflowMenuOpen.value).toBe(false)
    expect(openDesignSystemDebugModal).toHaveBeenCalled()

    expect(api.zoomInFromPalette()).toBe(false)
    expect(api.zoomOutFromPalette()).toBe(false)
    expect(api.resetZoomFromPalette()).toBe(false)

    scope.stop()
  })
})
