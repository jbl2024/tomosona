import { createApp, defineComponent, nextTick, ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { useEditorPathWatchers } from './useEditorPathWatchers'

async function flushUi() {
  await nextTick()
  await Promise.resolve()
  await new Promise<void>((resolve) => setTimeout(resolve, 0))
  await nextTick()
}

describe('useEditorPathWatchers', () => {
  it('increments request ids and loads current path on switch', async () => {
    const root = document.createElement('div')
    document.body.appendChild(root)

    const path = ref('a.md')
    const openPaths = ref(['a.md'])
    const nextRequestId = vi.fn(() => 1)
    const loadCurrentFile = vi.fn(async () => {})

    const Harness = defineComponent({
      setup() {
        useEditorPathWatchers({
          path,
          openPaths,
          holder: ref(document.createElement('div')),
          currentPath: ref('a.md'),
          nextRequestId,
          ensureSession: vi.fn(() => ({ scrollTop: 0 } as any)),
          setActiveSession: vi.fn(),
          loadCurrentFile,
          captureCaret: vi.fn(),
          getSession: vi.fn(() => ({ scrollTop: 0 } as any)),
          getActivePath: vi.fn(() => 'a.md'),
          setActivePath: vi.fn(),
          clearActiveEditor: vi.fn(),
          listPaths: vi.fn(() => ['a.md']),
          closePath: vi.fn(),
          resetPropertySchemaState: vi.fn(),
          emitEmptyProperties: vi.fn(),
          closeSlashMenu: vi.fn(),
          closeWikilinkMenu: vi.fn(),
          closeBlockMenu: vi.fn(),
          hideTableToolbarAnchor: vi.fn(),
          emitEmptyOutline: vi.fn(),
          onMountInit: vi.fn(async () => {}),
          onUnmountCleanup: vi.fn(async () => {})
        })
        return () => null
      }
    })

    const app = createApp(Harness)
    app.mount(root)
    await flushUi()

    path.value = 'b.md'
    await flushUi()

    expect(nextRequestId).toHaveBeenCalled()
    expect(loadCurrentFile).toHaveBeenCalledWith('b.md', { requestId: 1 })

    app.unmount()
    document.body.innerHTML = ''
  })

  it('resets transient UI and emits empty payloads when path clears', async () => {
    const root = document.createElement('div')
    document.body.appendChild(root)

    const path = ref('a.md')
    const openPaths = ref(['a.md'])
    const setActivePath = vi.fn()
    const emitEmptyProperties = vi.fn()
    const emitEmptyOutline = vi.fn()
    const closeWikilinkMenu = vi.fn()

    const Harness = defineComponent({
      setup() {
        useEditorPathWatchers({
          path,
          openPaths,
          holder: ref(document.createElement('div')),
          currentPath: ref('a.md'),
          nextRequestId: vi.fn(() => 1),
          ensureSession: vi.fn(() => ({ scrollTop: 0 } as any)),
          setActiveSession: vi.fn(),
          loadCurrentFile: vi.fn(async () => {}),
          captureCaret: vi.fn(),
          getSession: vi.fn(() => ({ scrollTop: 0 } as any)),
          getActivePath: vi.fn(() => 'a.md'),
          setActivePath,
          clearActiveEditor: vi.fn(),
          listPaths: vi.fn(() => ['a.md']),
          closePath: vi.fn(),
          resetPropertySchemaState: vi.fn(),
          emitEmptyProperties,
          closeSlashMenu: vi.fn(),
          closeWikilinkMenu,
          closeBlockMenu: vi.fn(),
          hideTableToolbarAnchor: vi.fn(),
          emitEmptyOutline,
          onMountInit: vi.fn(async () => {}),
          onUnmountCleanup: vi.fn(async () => {})
        })
        return () => null
      }
    })

    const app = createApp(Harness)
    app.mount(root)
    await flushUi()

    path.value = ''
    await flushUi()

    expect(setActivePath).toHaveBeenCalledWith('')
    expect(emitEmptyProperties).toHaveBeenCalled()
    expect(emitEmptyOutline).toHaveBeenCalled()
    expect(closeWikilinkMenu).toHaveBeenCalled()

    app.unmount()
    document.body.innerHTML = ''
  })

  it('closes sessions removed from openPaths except active path', async () => {
    const root = document.createElement('div')
    document.body.appendChild(root)

    const path = ref('a.md')
    const openPaths = ref(['a.md', 'b.md'])
    const closePath = vi.fn()

    const Harness = defineComponent({
      setup() {
        useEditorPathWatchers({
          path,
          openPaths,
          holder: ref(document.createElement('div')),
          currentPath: ref('a.md'),
          nextRequestId: vi.fn(() => 1),
          ensureSession: vi.fn(() => ({ scrollTop: 0 } as any)),
          setActiveSession: vi.fn(),
          loadCurrentFile: vi.fn(async () => {}),
          captureCaret: vi.fn(),
          getSession: vi.fn(() => ({ scrollTop: 0 } as any)),
          getActivePath: vi.fn(() => 'a.md'),
          setActivePath: vi.fn(),
          clearActiveEditor: vi.fn(),
          listPaths: vi.fn(() => ['a.md', 'b.md', 'c.md']),
          closePath,
          resetPropertySchemaState: vi.fn(),
          emitEmptyProperties: vi.fn(),
          closeSlashMenu: vi.fn(),
          closeWikilinkMenu: vi.fn(),
          closeBlockMenu: vi.fn(),
          hideTableToolbarAnchor: vi.fn(),
          emitEmptyOutline: vi.fn(),
          onMountInit: vi.fn(async () => {}),
          onUnmountCleanup: vi.fn(async () => {})
        })
        return () => null
      }
    })

    const app = createApp(Harness)
    app.mount(root)
    await flushUi()

    openPaths.value = ['a.md']
    await flushUi()

    expect(closePath).toHaveBeenCalledWith('b.md')
    expect(closePath).toHaveBeenCalledWith('c.md')
    expect(closePath).not.toHaveBeenCalledWith('a.md')

    app.unmount()
    document.body.innerHTML = ''
  })

  it('resets the holder scroll to the incoming fresh session offset before its load finishes', async () => {
    const root = document.createElement('div')
    document.body.appendChild(root)

    const path = ref('a.md')
    const openPaths = ref(['a.md'])
    const holderEl = document.createElement('div')
    document.body.appendChild(holderEl)
    // The load of the incoming file never resolves: the scroll reset must not
    // depend on load completion.
    const loadCurrentFile = vi.fn(() => new Promise<void>(() => {}))
    const sessions: Record<string, any> = {
      'a.md': { scrollTop: 0, isLoaded: true, editor: {} },
      'b.md': { scrollTop: 0, isLoaded: false, editor: {} }
    }

    const Harness = defineComponent({
      setup() {
        useEditorPathWatchers({
          path,
          openPaths,
          holder: ref(holderEl),
          currentPath: ref('a.md'),
          nextRequestId: vi.fn(() => 1),
          ensureSession: vi.fn((p: string) => sessions[p]),
          setActiveSession: vi.fn(),
          loadCurrentFile,
          captureCaret: vi.fn(),
          getSession: vi.fn((p: string) => sessions[p] ?? null),
          getActivePath: vi.fn(() => 'a.md'),
          setActivePath: vi.fn(),
          clearActiveEditor: vi.fn(),
          listPaths: vi.fn(() => ['a.md', 'b.md']),
          closePath: vi.fn(),
          resetPropertySchemaState: vi.fn(),
          emitEmptyProperties: vi.fn(),
          closeSlashMenu: vi.fn(),
          closeWikilinkMenu: vi.fn(),
          closeBlockMenu: vi.fn(),
          hideTableToolbarAnchor: vi.fn(),
          emitEmptyOutline: vi.fn(),
          onMountInit: vi.fn(async () => {}),
          onUnmountCleanup: vi.fn(async () => {})
        })
        return () => null
      }
    })

    const app = createApp(Harness)
    app.mount(root)
    await flushUi()

    // The reader scrolled file A to the bottom; the shared holder keeps that offset.
    holderEl.scrollTop = 500

    path.value = 'b.md'
    await flushUi()

    // First open of b.md (fresh session, scrollTop 0): the holder must be reset
    // to the top immediately, not left at A's offset until the load resolves.
    expect(sessions['a.md'].scrollTop).toBe(500)
    expect(holderEl.scrollTop).toBe(0)
    expect(loadCurrentFile).toHaveBeenCalledWith('b.md', { requestId: 1 })

    app.unmount()
    holderEl.remove()
    document.body.innerHTML = ''
  })

  it('captures caret from editor state even when focus is outside the holder (tab click)', async () => {
    const root = document.createElement('div')
    document.body.appendChild(root)

    const path = ref('a.md')
    const openPaths = ref(['a.md', 'b.md'])
    const holderEl = document.createElement('div')
    const focusable = document.createElement('button')
    holderEl.appendChild(focusable)
    document.body.appendChild(holderEl)
    const captureCaret = vi.fn()

    const Harness = defineComponent({
      setup() {
        useEditorPathWatchers({
          path,
          openPaths,
          holder: ref(holderEl),
          currentPath: ref('a.md'),
          nextRequestId: vi.fn(() => 1),
          ensureSession: vi.fn(() => ({ scrollTop: 0 } as any)),
          setActiveSession: vi.fn(),
          loadCurrentFile: vi.fn(async () => {}),
          captureCaret,
          getSession: vi.fn(() => ({ scrollTop: 0 } as any)),
          getActivePath: vi.fn(() => 'a.md'),
          setActivePath: vi.fn(),
          clearActiveEditor: vi.fn(),
          listPaths: vi.fn(() => ['a.md', 'b.md']),
          closePath: vi.fn(),
          resetPropertySchemaState: vi.fn(),
          emitEmptyProperties: vi.fn(),
          closeSlashMenu: vi.fn(),
          closeWikilinkMenu: vi.fn(),
          closeBlockMenu: vi.fn(),
          hideTableToolbarAnchor: vi.fn(),
          emitEmptyOutline: vi.fn(),
          onMountInit: vi.fn(async () => {}),
          onUnmountCleanup: vi.fn(async () => {})
        })
        return () => null
      }
    })

    const app = createApp(Harness)
    app.mount(root)
    await flushUi()

    // A tab click moves focus to the tab strip; the selection must still be
    // captured so it survives the switch.
    path.value = 'b.md'
    await flushUi()
    expect(captureCaret).toHaveBeenCalledWith('a.md')

    focusable.focus()
    path.value = 'a.md'
    await flushUi()
    expect(captureCaret).toHaveBeenCalledWith('b.md')

    app.unmount()
    holderEl.remove()
    document.body.innerHTML = ''
  })
})
