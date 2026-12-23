import { createApp, defineComponent, h, nextTick, ref, type Ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Editor } from '@tiptap/vue-3'
import { useEditorDocumentRuntime } from './useEditorDocumentRuntime'

type Deferred<T> = {
  promise: Promise<T>
  resolve: (value: T) => void
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((res) => {
    resolve = res
  })
  return { promise, resolve }
}

async function flushUi() {
  await nextTick()
  await Promise.resolve()
  await new Promise<void>((resolve) => setTimeout(resolve, 0))
  await nextTick()
}

async function flushMicrotasks() {
  await nextTick()
  await Promise.resolve()
  await nextTick()
}

function createEditorStub() {
  return {
    commands: {
      setContent: vi.fn(),
      command: vi.fn(() => true),
      focus: vi.fn(),
      setMeta: vi.fn(),
      setTextSelection: vi.fn()
    },
    view: {
      focus: vi.fn(),
      posAtCoords: vi.fn(() => null),
      coordsAtPos: vi.fn(() => ({ top: 0, bottom: 0, left: 0, right: 0 }))
    },
    destroy: vi.fn(),
    getJSON: vi.fn(() => ({ type: 'doc', content: [] })),
    state: {
      doc: {
        content: { size: 100 },
        descendants: vi.fn(),
        forEach: vi.fn()
      }
    },
    chain: vi.fn(() => ({
      focus: vi.fn(() => ({
        setTextSelection: vi.fn(() => ({ run: vi.fn() }))
      }))
    }))
  } as unknown as Editor
}

function createLoadingState() {
  return {
    isLoadingLargeDocument: ref(false),
    loadStageLabel: ref(''),
    loadProgressPercent: ref(0),
    loadProgressIndeterminate: ref(false),
    loadDocumentStats: ref(null)
  }
}

function createHarness(options: {
  path?: string
  openPaths?: string[]
  openFile?: (path: string) => Promise<string>
  saveFile?: (path: string, text: string, options: { explicit: boolean }) => Promise<{ persisted: boolean }>
  renameFileFromTitle?: (path: string, title: string) => Promise<{ path: string; title: string }>
  initializeUi?: () => Promise<void>
  disposeUi?: () => Promise<void>
  isEditingTitle?: () => boolean
} = {}) {
  const path = ref(options.path ?? 'a.md')
  const openPaths = ref(options.openPaths ?? [path.value])
  const activeEditor = ref<Editor | null>(null) as Ref<Editor | null>
  const holderEl = document.createElement('div')
  const openFile = vi.fn(options.openFile ?? (async () => '# A\n\nAlpha'))
  const saveFile = vi.fn(options.saveFile ?? (async () => ({ persisted: true })))
  const renameFileFromTitle = vi.fn(options.renameFileFromTitle ?? (async (valuePath: string, title: string) => ({ path: valuePath, title })))
  const emitStatus = vi.fn()
  const emitOutline = vi.fn()
  const emitProperties = vi.fn()
  const emitPathRenamed = vi.fn()
  const emitExternalReload = vi.fn()
  const syncAfterSessionChange = vi.fn()
  const syncAfterDocumentChange = vi.fn()
  const initializeUi = vi.fn(options.initializeUi ?? (async () => {}))
  const disposeUi = vi.fn(options.disposeUi ?? (async () => {}))
  const interaction = {
    captureCaret: vi.fn(),
    restoreCaret: vi.fn(() => false),
    clearOutlineTimer: vi.fn(),
    emitOutlineSoon: vi.fn(),
    closeSlashMenu: vi.fn(),
    closeWikilinkMenu: vi.fn(),
    syncWikilinkUiFromPluginState: vi.fn()
  }

  let runtime!: ReturnType<typeof useEditorDocumentRuntime>
  const app = createApp(defineComponent({
    setup() {
      runtime = useEditorDocumentRuntime({
        documentInputPort: {
          path,
          openPaths,
          openFile,
          saveFile,
          renameFileFromTitle,
          loadPropertyTypeSchema: async () => ({}),
          savePropertyTypeSchema: async () => {}
        },
        documentOutputPort: {
          emitStatus,
          emitOutline,
          emitProperties,
          emitPathRenamed,
          emitExternalReload
        },
        documentSessionPort: {
          holder: ref(holderEl),
          activeEditor,
          isEditingTitle: options.isEditingTitle ?? (() => false),
          createSessionEditor: () => createEditorStub()
        },
        documentUiPort: {
          loading: createLoadingState(),
          largeDocThreshold: 40_000,
          resetTransientUi: vi.fn(),
          syncLayout: vi.fn(),
          hideTableToolbarAnchor: vi.fn(),
          closeCompetingMenus: vi.fn(),
          syncAfterSessionChange,
          syncAfterDocumentChange,
          initializeUi,
          disposeUi,
          interaction
        }
      })
      return () => h('div')
    }
  }))

  return {
    app,
    path,
    openPaths,
    activeEditor,
    holderEl,
    openFile,
    saveFile,
    renameFileFromTitle,
    emitStatus,
    emitOutline,
    emitProperties,
    emitPathRenamed,
    syncAfterSessionChange,
    syncAfterDocumentChange,
    initializeUi,
    disposeUi,
    interaction,
    get runtime() {
      return runtime
    }
  }
}

describe('useEditorDocumentRuntime', () => {
  afterEach(() => {
    vi.useRealTimers()
    document.body.innerHTML = ''
  })

  it('loads the active file on mount, activates the session, and tracks render paths', async () => {
    const harness = createHarness({
      openPaths: ['a.md', 'b.md'],
      openFile: async (valuePath: string) => (valuePath === 'a.md' ? '# A\n\nAlpha' : '# B\n\nBeta')
    })

    harness.app.mount(document.createElement('div'))
    await flushUi()

    expect(harness.openFile).toHaveBeenCalledWith('a.md')
    expect(harness.runtime.currentPath.value).toBe('a.md')
    expect(harness.runtime.renderPaths.value).toEqual(['a.md', 'b.md'])
    expect(harness.runtime.getSession('a.md')).toBeTruthy()
    expect(harness.runtime.getSession('a.md')?.isLoaded).toBe(true)
    expect(harness.activeEditor.value).toBe(harness.runtime.getSession('a.md')?.editor ?? null)
    expect(harness.syncAfterSessionChange).toHaveBeenCalled()

    harness.app.unmount()
  })

  it('restores the remembered scroll and refocuses the editor when switching between loaded tabs', async () => {
    const harness = createHarness({
      openPaths: ['a.md', 'b.md'],
      openFile: async (valuePath: string) => (valuePath === 'a.md' ? '# A\n\nAlpha' : '# B\n\nBeta')
    })

    harness.app.mount(document.createElement('div'))
    await flushUi()

    const sessionA = harness.runtime.getSession('a.md')
    const sessionB = harness.runtime.ensureSession('b.md')
    if (!sessionA || !sessionB) throw new Error('sessions missing')
    sessionA.scrollTop = 111
    sessionB.isLoaded = true
    sessionB.scrollTop = 222
    sessionB.caret = { kind: 'pm-selection', from: 5, to: 7 }
    harness.holderEl.scrollTop = 111

    harness.path.value = 'b.md'
    await flushUi()

    // Scroll is restored for the incoming tab (no top-of-doc flash), the
    // remembered caret is re-applied, and the editor is refocused so the
    // cursor stays visible across the switch.
    expect(harness.holderEl.scrollTop).toBe(222)
    expect(sessionB.editor.commands.setTextSelection).toHaveBeenCalledWith({ from: 5, to: 7 })
    expect(sessionB.editor.view.focus).toHaveBeenCalled()
    expect(harness.runtime.currentPath.value).toBe('b.md')

    harness.app.unmount()
  })

  it('restores the exact scroll position via the PM anchor when the view supports coordinates', async () => {
    const harness = createHarness({
      openPaths: ['a.md', 'b.md'],
      openFile: async (valuePath: string) => (valuePath === 'a.md' ? '# A\n\nAlpha' : '# B\n\nBeta')
    })

    harness.app.mount(document.createElement('div'))
    await flushUi()

    const sessionA = harness.runtime.getSession('a.md')
    const sessionB = harness.runtime.ensureSession('b.md')
    if (!sessionA || !sessionB) throw new Error('sessions missing')
    sessionA.scrollTop = 111
    sessionB.isLoaded = true
    sessionB.scrollTop = 50
    sessionB.scrollAnchor = { pos: 20, viewOffset: -30 }
    // B's anchor is at document y 700; viewport coordinates track the current scroll.
    sessionB.editor.view.coordsAtPos = vi.fn(() => ({
      top: 700 - harness.holderEl.scrollTop,
      bottom: 720 - harness.holderEl.scrollTop,
      left: 0,
      right: 0
    })) as never
    harness.holderEl.scrollTop = 111

    harness.path.value = 'b.md'
    await flushUi()

    // Anchor math: document y(700) - viewOffset(-30) = 730,
    // i.e. the exact visual position, not the raw stored offset 50.
    expect(harness.holderEl.scrollTop).toBe(730)

    harness.app.unmount()
  })

  it('clears the active editor and emits empty document state when the path becomes empty', async () => {
    const harness = createHarness()

    harness.app.mount(document.createElement('div'))
    await flushUi()

    harness.path.value = ''
    harness.openPaths.value = []
    await flushUi()

    expect(harness.activeEditor.value).toBeNull()
    expect(harness.runtime.currentPath.value).toBe('')
    expect(harness.emitOutline).toHaveBeenLastCalledWith([])
    expect(harness.emitProperties).toHaveBeenLastCalledWith({ path: '', items: [], parseErrorCount: 0 })
    expect(harness.interaction.closeWikilinkMenu).toHaveBeenCalled()

    harness.app.unmount()
  })

  it('drops stale load completion when the active path switches before the first load resolves', async () => {
    const aLoad = deferred<string>()
    const harness = createHarness({
      openPaths: ['a.md', 'b.md'],
      openFile: async (valuePath: string) => {
        if (valuePath === 'a.md') return aLoad.promise
        return '# B\n\nBeta'
      }
    })

    harness.app.mount(document.createElement('div'))
    await flushUi()

    harness.path.value = 'b.md'
    await flushUi()
    aLoad.resolve('# A\n\nAlpha')
    await flushUi()

    expect(harness.runtime.currentPath.value).toBe('b.md')
    expect(harness.runtime.getSession('b.md')?.isLoaded).toBe(true)
    expect(harness.runtime.getSession('b.md')?.loadedText).toContain('Beta')
    expect(harness.runtime.getSession('a.md')?.isLoaded).toBe(false)
    expect(harness.runtime.getSession('a.md')?.loadedText).toBe('')
    expect(harness.runtime.getSession('a.md')?.editor.commands.setContent).not.toHaveBeenCalled()

    harness.app.unmount()
  })

  it('resets the holder scroll to the top when switching to a not-yet-loaded file, before its load resolves', async () => {
    const bLoad = deferred<string>()
    const harness = createHarness({
      openPaths: ['a.md'],
      openFile: async (valuePath: string) => {
        if (valuePath === 'a.md') return '# A\n\nAlpha'
        return bLoad.promise
      }
    })

    harness.app.mount(document.createElement('div'))
    await flushUi()

    // The reader scrolled file A to the bottom.
    harness.holderEl.scrollTop = 500

    // Wikilink click: tab b.md is added and activated; its load stays in flight.
    harness.openPaths.value = ['a.md', 'b.md']
    harness.path.value = 'b.md'
    await flushUi()

    // The outgoing file's offset is captured, and the fresh incoming session
    // resets the shared holder to its own offset (0) without waiting for the load.
    expect(harness.runtime.getSession('a.md')?.scrollTop).toBe(500)
    expect(harness.runtime.getSession('b.md')?.isLoaded).toBe(false)
    expect(harness.holderEl.scrollTop).toBe(0)

    bLoad.resolve('# B\n\nBeta')
    await flushUi()
    expect(harness.runtime.getSession('b.md')?.isLoaded).toBe(true)
    expect(harness.holderEl.scrollTop).toBe(0)

    harness.app.unmount()
  })

  it('keeps the renamed session rendered and active before parent props catch up', async () => {
    const harness = createHarness({
      path: 'a.md',
      openPaths: ['a.md'],
      openFile: async () => '# A\n\nAlpha',
      renameFileFromTitle: async () => ({ path: 'b.md', title: 'Renamed' })
    })

    harness.app.mount(document.createElement('div'))
    await flushUi()

    await harness.runtime.saveCurrentFile(false)
    await flushMicrotasks()

    expect(harness.emitPathRenamed).toHaveBeenCalledWith({ from: 'a.md', to: 'b.md', manual: false })
    expect(harness.runtime.currentPath.value).toBe('b.md')
    expect(harness.runtime.renderPaths.value).toContain('b.md')
    expect(harness.runtime.getSession('b.md')).toBeTruthy()
    expect(harness.activeEditor.value).toBe(harness.runtime.getSession('b.md')?.editor ?? null)

    harness.app.unmount()
  })

  it('cancels in-flight loads when the runtime unmounts', async () => {
    const aLoad = deferred<string>()
    const harness = createHarness({
      openFile: async () => aLoad.promise
    })

    harness.app.mount(document.createElement('div'))
    await flushUi()

    const sessionBeforeUnmount = harness.runtime.getSession('a.md')
    expect(sessionBeforeUnmount).toBeTruthy()
    harness.app.unmount()

    aLoad.resolve('# A\n\nAlpha')
    await flushUi()

    expect(sessionBeforeUnmount?.isLoaded).toBe(false)
    expect(sessionBeforeUnmount?.loadedText).toBe('')
    expect(harness.activeEditor.value).toBeNull()
  })

  it('marks title edits dirty, clears save errors, and autosaves after the idle window', async () => {
    vi.useFakeTimers()
    const harness = createHarness()

    harness.app.mount(document.createElement('div'))
    await flushMicrotasks()
    harness.emitStatus.mockClear()
    harness.saveFile.mockClear()

    harness.runtime.onTitleInput('Renamed title')
    await flushMicrotasks()

    expect(harness.emitStatus).toHaveBeenCalledWith(
      expect.objectContaining({ path: 'a.md', dirty: true, saveError: '' })
    )

    await vi.advanceTimersByTimeAsync(1_900)
    await flushMicrotasks()

    expect(harness.saveFile).toHaveBeenCalled()
    harness.app.unmount()
  })

  it.todo('does not surface a false conflict when a manual title rename save receives its own watcher sequence')

  it('marks editor changes dirty and schedules autosave plus outline sync', async () => {
    vi.useFakeTimers()
    const harness = createHarness()

    harness.app.mount(document.createElement('div'))
    await flushMicrotasks()
    harness.emitStatus.mockClear()
    harness.saveFile.mockClear()

    harness.runtime.onEditorDocChanged('a.md')
    await flushMicrotasks()

    expect(harness.emitStatus).toHaveBeenCalledWith(
      expect.objectContaining({ path: 'a.md', dirty: true, saveError: '' })
    )
    expect(harness.interaction.emitOutlineSoon).toHaveBeenCalledWith('a.md')
    expect(harness.syncAfterDocumentChange).toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(1_900)
    await flushMicrotasks()

    expect(harness.saveFile).toHaveBeenCalled()
    harness.app.unmount()
  })

  it('renders blocks without re-emitting updates and restores holder scroll', async () => {
    const harness = createHarness()

    harness.app.mount(document.createElement('div'))
    await flushUi()

    const editor = harness.activeEditor.value as ReturnType<typeof createEditorStub>
    harness.holderEl.scrollTop = 128

    await harness.runtime.renderBlocks([{ id: 'b1', type: 'paragraph', data: { text: 'Hello' } } as any])

    expect(editor.commands.setContent).toHaveBeenCalledWith(expect.any(Object), { emitUpdate: false })
    expect(harness.holderEl.scrollTop).toBe(128)
    expect(harness.syncAfterDocumentChange).toHaveBeenCalled()

    harness.app.unmount()
  })

  it('initializes UI before document loading and disposes UI plus sessions on unmount', async () => {
    const harness = createHarness()

    harness.app.mount(document.createElement('div'))
    await flushUi()

    const initOrder = harness.initializeUi.mock.invocationCallOrder[0]
    const loadOrder = harness.openFile.mock.invocationCallOrder[0]
    expect(initOrder).toBeLessThan(loadOrder)

    harness.app.unmount()
    await flushUi()

    expect(harness.disposeUi).toHaveBeenCalled()
    expect(harness.activeEditor.value).toBeNull()
    expect(harness.runtime.sessionStore.listPaths()).toEqual([])
  })
})
