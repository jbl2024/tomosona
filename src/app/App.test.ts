import { createApp, defineComponent, h, nextTick, type App as VueApp } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Mock Tauri IPC layer before any app module imports it.
const { invoke, selectFolder, unlisten, listen } = vi.hoisted(() => ({
  invoke: vi.fn(),
  selectFolder: vi.fn(),
  unlisten: vi.fn(),
  listen: vi.fn(),
}))
vi.mock('@tauri-apps/api/core', () => ({ invoke }))
vi.mock('@tauri-apps/api/event', () => ({
  listen,
  emit: vi.fn().mockResolvedValue(undefined),
}))

// Stub factory must be hoisted too, since vi.mock factories run at import time.
const { stub } = vi.hoisted(() => ({
  stub: (name: string) => defineComponent({
    name,
    inheritAttrs: false,
    props: ['hasWorkspace', 'workingFolderPath', 'shortcutsModalVisible', 'shortcutsFilterQuery',
      'newFileModalVisible', 'newFilePathInput', 'newFileModalError', 'activeDocumentPath',
      'quickOpenVisible', 'quickOpenQuery', 'settingsVisible', 'themePickerVisible',
      'overflowMenuOpen', 'zoomPercentLabel', 'spellcheckDictionaryModalVisible',
      'spellcheckDictionaryWorkspacePath'],
    setup(props, { slots, emit, expose }) {
      if (name === 'EditorPaneGrid') {
        expose({
          focusEditor: () => {}, getPaneScrollTop: () => 0, setPaneScrollTop: () => {},
          getSelectionText: () => '', getSelectionMarkdown: () => '',
          zoomIn: () => 1.4, zoomOut: () => 0.9, resetZoom: () => 1,
        })
      }
      if (name === 'AppShellWorkspaceSurface') expose({ getSelectedFilePath: () => null })
      // Exercise App's props/events contract while keeping domain views stubbed.
      return () => h('div', {
        'data-stub': name,
        'data-workspace': props.workingFolderPath,
        'data-has-workspace': String(props.hasWorkspace),
        'data-shortcuts-filter': props.shortcutsFilterQuery,
        'data-active-file': props.activeDocumentPath,
        'data-zoom': props.zoomPercentLabel,
      }, [
        ...(name === 'AppShellChromeSurface' ? [
          h('button', { 'data-action': 'shortcuts', onClick: () => emit('open-shortcuts') }, 'Shortcuts'),
          h('button', { 'data-action': 'close-workspace', onClick: () => emit('close-workspace') }, 'Close workspace'),
          h('button', { 'data-action': 'open-search', onClick: () => emit('open-search') }, 'Search'),
          h('button', { 'data-action': 'command-palette', onClick: () => emit('open-command-palette') }, 'Commands'),
          h('button', { 'data-action': 'theme-picker', onClick: () => emit('open-theme-picker') }, 'Themes'),
          h('button', { 'data-action': 'overflow', onClick: () => emit('toggle-overflow') }, 'Menu'),
        ] : []),
        ...(name === 'AppShellChromeSurface' && props.overflowMenuOpen ? [
          h('div', { 'data-menu': 'overflow' }, [
            h('button', { 'data-action': 'zoom-in', onClick: () => emit('zoom-in') }, 'Zoom in'),
            h('button', { 'data-action': 'zoom-out', onClick: () => emit('zoom-out') }, 'Zoom out'),
            h('button', { 'data-action': 'reset-zoom', onClick: () => emit('reset-zoom') }, 'Reset zoom'),
          ]),
        ] : []),
        ...(name === 'AppShellOverlays' && props.quickOpenVisible ? [
          h('div', { 'data-modal': 'quick-open' }, [
            h('input', {
              'data-quick-open-input': 'true', value: props.quickOpenQuery,
              onInput: (event: Event) => emit('update-quick-open-query', (event.target as HTMLInputElement).value),
            }),
            h('button', {
              'data-action': 'palette-settings',
              onClick: () => emit('quick-open-select-palette-result', {
                kind: 'command', actionId: 'open-settings', label: 'Settings', matchKind: 'exact',
              }),
            }, 'Settings'),
          ]),
        ] : []),
        ...(name === 'AppShellOverlays' && props.settingsVisible ? [
          h('div', { 'data-modal': 'settings' }, [
            h('button', { 'data-action': 'close-settings', onClick: () => emit('close-settings') }, 'Close settings'),
          ]),
        ] : []),
        ...(name === 'AppShellOverlays' && props.themePickerVisible ? [
          h('div', { 'data-modal': 'theme-picker' }, [
            h('input', { 'data-theme-picker-input': 'true' }),
            h('button', { 'data-action': 'preview-theme', onClick: () => emit('theme-picker-preview', 'tokyo-night') }, 'Preview'),
            h('button', { 'data-action': 'select-theme', onClick: () => emit('theme-picker-select', 'tokyo-night') }, 'Select'),
            h('button', { 'data-action': 'cancel-theme', onClick: () => emit('close-theme-picker') }, 'Cancel'),
          ]),
        ] : []),
        ...(name === 'AppShellWorkspaceSurface' ? [
          h('button', { 'data-action': 'select-workspace', onClick: () => emit('select-working-folder') }, 'Open workspace'),
          h('button', {
            'data-action': 'create-note',
            onClick: () => emit('explorer-request-create', { parentPath: props.workingFolderPath, entryKind: 'file' }),
          }, 'Create note'),
        ] : []),
        ...(name === 'AppShellOverlays' && props.newFileModalVisible ? [
          h('div', { 'data-modal': 'new-file' }, [
            h('input', {
              'data-new-file-input': 'true',
              value: props.newFilePathInput,
              onInput: (event: Event) => emit('update-new-file-path', (event.target as HTMLInputElement).value),
            }),
            h('p', { 'data-error': 'new-file' }, props.newFileModalError),
            h('button', { 'data-action': 'submit-note', onClick: () => emit('submit-new-file') }, 'Create'),
            h('button', { 'data-action': 'cancel-note', onClick: () => emit('close-new-file') }, 'Cancel'),
          ]),
        ] : []),
        ...(name === 'AppShellOverlays' && props.shortcutsModalVisible ? [
          h('div', { 'data-modal': 'shortcuts' }, [
            h('input', {
              'data-input': 'shortcuts-filter',
              value: props.shortcutsFilterQuery,
              onInput: (event: Event) => emit('update-shortcuts-filter-query', (event.target as HTMLInputElement).value),
            }),
            h('button', { 'data-action': 'close-shortcuts', onClick: () => emit('close-shortcuts') }, 'Close'),
          ]),
        ] : []),
        ...(name === 'AppShellOverlays' ? [
          h('button', {
            'data-action': 'palette-shortcuts',
            onClick: () => emit('quick-open-select-palette-result', {
              kind: 'command', actionId: 'show-shortcuts', label: 'Shortcuts', matchKind: 'exact',
            }),
          }, 'Run shortcuts command'),
          h('button', {
            'data-action': 'palette-dictionary',
            onClick: () => emit('quick-open-select-palette-result', {
              kind: 'command', actionId: 'manage-spellcheck-dictionary', label: 'Dictionary', matchKind: 'exact',
            }),
          }, 'Manage dictionary'),
        ] : []),
        ...(name === 'AppShellOverlays' && props.spellcheckDictionaryModalVisible ? [
          h('div', {
            'data-modal': 'spellcheck-dictionary',
            'data-dictionary-workspace': props.spellcheckDictionaryWorkspacePath,
          }, [
            h('button', { 'data-action': 'close-dictionary', onClick: () => emit('close-spellcheck-dictionary') }, 'Close'),
          ]),
        ] : []),
        slots.default?.(),
        slots.center?.(),
      ])
    },
  }),
}))

vi.mock('./components/panes/EditorPaneGrid.vue', () => ({
  default: stub('EditorPaneGrid'),
}))
vi.mock('./components/app/AppShellChromeSurface.vue', () => ({
  default: stub('AppShellChromeSurface'),
}))
vi.mock('./components/app/AppShellWorkspaceSurface.vue', () => ({
  default: stub('AppShellWorkspaceSurface'),
}))
vi.mock('./components/app/WorkspaceStatusBar.vue', () => ({
  default: stub('WorkspaceStatusBar'),
}))
vi.mock('./components/app/AppShellOverlays.vue', () => ({
  default: stub('AppShellOverlays'),
}))
vi.mock('../shared/components/ui/PagePasswordDialog.vue', () => ({
  default: stub('PagePasswordDialog'),
}))

import App from './App.vue'

// jsdom does not implement matchMedia; App.vue reads it during setup.
if (typeof window !== 'undefined' && !window.matchMedia) {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    onchange: null,
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
}

const mountedApps: VueApp[] = []
const workspaceStorageKey = 'tomosona.working-folder.path'

function mountApp() {
  const el = document.createElement('div')
  document.body.appendChild(el)
  const app = createApp(App)
  mountedApps.push(app)
  app.mount(el)
  return { app, el }
}

function click(el: HTMLElement, action: string) {
  const button = el.querySelector<HTMLButtonElement>(`[data-action="${action}"]`)
  expect(button).not.toBeNull()
  button!.click()
}

function workspacePath(el: HTMLElement) {
  return el.querySelector('[data-stub="AppShellWorkspaceSurface"]')?.getAttribute('data-workspace')
}

describe('App shell integration', () => {
  beforeEach(() => {
    invoke.mockReset()
    selectFolder.mockReset()
    unlisten.mockReset()
    listen.mockReset()
    listen.mockResolvedValue(unlisten)
    invoke.mockImplementation(async (command: string, args?: { path?: string }) => {
      switch (command) {
        case 'select_working_folder': return selectFolder()
        case 'set_working_folder': return args?.path
        case 'list_workspace_files':
        case 'list_markdown_files':
        case 'list_children':
        case 'list_favorites':
        case 'backlinks_for_path':
        case 'read_index_logs': return []
        case 'page_protection_status': return []
        case 'read_index_overview_stats': return { processed_notes_count: 0, workspace_notes_count: 0 }
        default: return undefined
      }
    })
    window.localStorage.clear()
    window.sessionStorage.clear()
    document.body.innerHTML = ''
  })

  afterEach(async () => {
    for (const app of mountedApps.splice(0)) app.unmount()
    await nextTick()
    document.body.innerHTML = ''
    window.localStorage.clear()
    window.sessionStorage.clear()
    vi.restoreAllMocks()
  })

  it('restores the saved workspace during boot and disposes its listeners on unmount', async () => {
    window.localStorage.setItem(workspaceStorageKey, '/vault/previous')
    const removeListener = vi.spyOn(window, 'removeEventListener')
    const { app, el } = mountApp()
    await vi.waitFor(() => {
      expect(workspacePath(el)).toBe('/vault/previous')
      expect(invoke).toHaveBeenCalledWith('init_db')
      expect(invoke).toHaveBeenCalledWith('list_favorites')
    })
    expect(el.querySelector('[data-stub="AppShellChromeSurface"]')).not.toBeNull()

    app.unmount()
    mountedApps.splice(mountedApps.indexOf(app), 1)
    expect(unlisten).toHaveBeenCalled()
    expect(removeListener).toHaveBeenCalledWith('page-protection-changed', expect.any(Function))
    expect(removeListener).toHaveBeenCalledWith('resize', expect.any(Function))
  })

  it('switches workspaces through the picker and closes the active workspace', async () => {
    selectFolder.mockResolvedValueOnce('/vault/first').mockResolvedValueOnce('/vault/second')
    const { el } = mountApp()
    await vi.waitFor(() => expect(listen).toHaveBeenCalled())

    for (const path of ['/vault/first', '/vault/second']) {
      click(el, 'select-workspace')
      await vi.waitFor(() => {
        expect(workspacePath(el)).toBe(path)
        expect(window.localStorage.getItem(workspaceStorageKey)).toBe(path)
        expect(invoke).toHaveBeenCalledWith('set_working_folder', { path })
      })
    }

    click(el, 'close-workspace')
    await vi.waitFor(() => {
      expect(workspacePath(el)).toBe('')
      expect(window.localStorage.getItem(workspaceStorageKey)).toBeNull()
      expect(invoke).toHaveBeenCalledWith('clear_working_folder')
    })
  })

  it('leaves the active workspace unchanged when the picker is canceled', async () => {
    window.localStorage.setItem(workspaceStorageKey, '/vault/previous')
    selectFolder.mockResolvedValue(null)
    const { el } = mountApp()
    await vi.waitFor(() => expect(invoke).toHaveBeenCalledWith('list_favorites'))
    invoke.mockClear()

    click(el, 'select-workspace')
    await vi.waitFor(() => expect(selectFolder).toHaveBeenCalledOnce())
    expect(workspacePath(el)).toBe('/vault/previous')
    expect(window.localStorage.getItem(workspaceStorageKey)).toBe('/vault/previous')
    expect(invoke).not.toHaveBeenCalledWith('set_working_folder', expect.anything())
  })

  it('opens and closes shortcuts through shell events and resets its filter on reopening', async () => {
    const { el } = mountApp()
    await vi.waitFor(() => expect(listen).toHaveBeenCalled())
    expect(el.querySelector('[data-modal="shortcuts"]')).toBeNull()

    click(el, 'shortcuts')
    await nextTick()
    const input = el.querySelector<HTMLInputElement>('[data-input="shortcuts-filter"]')!
    expect(input).not.toBeNull()
    input.value = 'workspace'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    await nextTick()
    expect(el.querySelector('[data-stub="AppShellOverlays"]')?.getAttribute('data-shortcuts-filter')).toBe('workspace')

    click(el, 'close-shortcuts')
    await nextTick()
    expect(el.querySelector('[data-modal="shortcuts"]')).toBeNull()
    click(el, 'shortcuts')
    await nextTick()
    expect(el.querySelector<HTMLInputElement>('[data-input="shortcuts-filter"]')?.value).toBe('')
  })

  it('routes a palette command through the action runner to the shortcuts modal', async () => {
    const { el } = mountApp()
    await vi.waitFor(() => expect(listen).toHaveBeenCalled())
    click(el, 'palette-shortcuts')
    await vi.waitFor(() => expect(el.querySelector('[data-modal="shortcuts"]')).not.toBeNull())
    click(el, 'close-shortcuts')
    await nextTick()
    expect(el.querySelector('[data-modal="shortcuts"]')).toBeNull()
  })

  it('opens universal search from the top bar without a command prefix', async () => {
    const { el } = mountApp()
    await vi.waitFor(() => expect(listen).toHaveBeenCalled())
    click(el, 'open-search')
    await vi.waitFor(() => expect(el.querySelector<HTMLInputElement>('[data-quick-open-input="true"]')?.value).toBe(''))
  })

  it('opens settings from the command palette and resets the palette on reopening', async () => {
    const { el } = mountApp()
    await vi.waitFor(() => expect(listen).toHaveBeenCalled())
    click(el, 'command-palette')
    await vi.waitFor(() => expect(el.querySelector<HTMLInputElement>('[data-quick-open-input="true"]')?.value).toBe('>'))
    click(el, 'palette-settings')
    await vi.waitFor(() => {
      expect(el.querySelector('[data-modal="quick-open"]')).toBeNull()
      expect(el.querySelector('[data-modal="settings"]')).not.toBeNull()
    })
    click(el, 'close-settings')
    await nextTick()
    expect(el.querySelector('[data-modal="settings"]')).toBeNull()
    click(el, 'command-palette')
    await vi.waitFor(() => expect(el.querySelector<HTMLInputElement>('[data-quick-open-input="true"]')?.value).toBe('>'))
  })

  it('opens the workspace dictionary from the palette and supports closing and reopening it', async () => {
    window.localStorage.setItem(workspaceStorageKey, '/vault')
    const { el } = mountApp()
    await vi.waitFor(() => expect(invoke).toHaveBeenCalledWith('list_favorites'))
    for (let attempt = 0; attempt < 2; attempt += 1) {
      click(el, 'command-palette')
      await vi.waitFor(() => expect(el.querySelector('[data-modal="quick-open"]')).not.toBeNull())
      click(el, 'palette-dictionary')
      await vi.waitFor(() => {
        expect(el.querySelector('[data-modal="quick-open"]')).toBeNull()
        expect(el.querySelector('[data-modal="spellcheck-dictionary"]')?.getAttribute('data-dictionary-workspace')).toBe('/vault')
      })
      click(el, 'close-dictionary')
      await nextTick()
      expect(el.querySelector('[data-modal="spellcheck-dictionary"]')).toBeNull()
    }
  })

  it('rolls back a canceled theme preview and persists only a confirmed selection', async () => {
    window.localStorage.setItem('tomosona.theme.preference', 'tomosona-light')
    const { el } = mountApp()
    await vi.waitFor(() => expect(listen).toHaveBeenCalled())
    click(el, 'theme-picker')
    await nextTick()
    click(el, 'preview-theme')
    expect(document.documentElement.dataset.theme).toBe('tokyo-night')
    expect(window.localStorage.getItem('tomosona.theme.preference')).toBe('tomosona-light')
    click(el, 'cancel-theme')
    await nextTick()
    expect(document.documentElement.dataset.theme).toBe('tomosona-light')
    expect(el.querySelector('[data-modal="theme-picker"]')).toBeNull()
    click(el, 'theme-picker')
    await nextTick()
    click(el, 'select-theme')
    await nextTick()
    expect(window.localStorage.getItem('tomosona.theme.preference')).toBe('tokyo-night')
    expect(document.documentElement.dataset.theme).toBe('tokyo-night')
    expect(el.querySelector('[data-modal="theme-picker"]')).toBeNull()
  })

  it('hydrates zoom, refreshes it when opening overflow, and reflects editor zoom actions', async () => {
    window.localStorage.setItem('tomosona:editor:zoom', '1.25')
    const { el } = mountApp()
    await vi.waitFor(() => expect(listen).toHaveBeenCalled())
    const chrome = el.querySelector('[data-stub="AppShellChromeSurface"]')!
    expect(chrome.getAttribute('data-zoom')).toBe('125%')
    expect(el.querySelector('[data-menu="overflow"]')).toBeNull()
    window.localStorage.setItem('tomosona:editor:zoom', '1.5')
    click(el, 'overflow')
    await nextTick()
    expect(chrome.getAttribute('data-zoom')).toBe('150%')
    click(el, 'zoom-in')
    await nextTick()
    expect(chrome.getAttribute('data-zoom')).toBe('140%')
    click(el, 'zoom-out')
    await nextTick()
    expect(chrome.getAttribute('data-zoom')).toBe('90%')
    click(el, 'reset-zoom')
    await nextTick()
    expect(chrome.getAttribute('data-zoom')).toBe('100%')
    click(el, 'overflow')
    await nextTick()
    expect(el.querySelector('[data-menu="overflow"]')).toBeNull()
  })

  it('clears workspace state and persistence when opening the selected folder fails', async () => {
    window.localStorage.setItem(workspaceStorageKey, '/vault/previous')
    const { el } = mountApp()
    await vi.waitFor(() => expect(invoke).toHaveBeenCalledWith('list_favorites'))
    const defaultInvoke = invoke.getMockImplementation()!
    invoke.mockImplementation((command: string, args?: { path?: string }) => {
      if (command === 'set_working_folder') return Promise.reject(new Error('Workspace unavailable'))
      return defaultInvoke(command, args)
    })
    selectFolder.mockResolvedValue('/vault/unavailable')

    click(el, 'select-workspace')
    await vi.waitFor(() => {
      expect(invoke).toHaveBeenCalledWith('set_working_folder', { path: '/vault/unavailable' })
      expect(workspacePath(el)).toBe('')
      expect(window.localStorage.getItem(workspaceStorageKey)).toBeNull()
      expect(el.querySelector('[data-stub="AppShellChromeSurface"]')?.getAttribute('data-has-workspace')).toBe('false')
    })
  })

  it('creates a note through explorer and modal events, then opens it in the editor pane', async () => {
    window.localStorage.setItem(workspaceStorageKey, '/vault')
    const { el } = mountApp()
    await vi.waitFor(() => expect(invoke).toHaveBeenCalledWith('list_favorites'))
    click(el, 'create-note')
    await nextTick()
    const input = el.querySelector<HTMLInputElement>('[data-new-file-input="true"]')!
    expect(document.activeElement).toBe(input)
    input.value = 'Workflow'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    await nextTick()
    click(el, 'submit-note')

    await vi.waitFor(() => {
      expect(invoke).toHaveBeenCalledWith('write_text_file', { path: '/vault/Workflow.md', content: '# Workflow' })
      expect(el.querySelector('[data-modal="new-file"]')).toBeNull()
      expect(el.querySelector('[data-stub="EditorPaneGrid"]')?.getAttribute('data-active-file')).toBe('/vault/Workflow.md')
    })
  })

  it('cancels note creation without writing and clears the form before reopening', async () => {
    window.localStorage.setItem(workspaceStorageKey, '/vault')
    const { el } = mountApp()
    await vi.waitFor(() => expect(invoke).toHaveBeenCalledWith('list_favorites'))
    click(el, 'create-note')
    await nextTick()
    const input = el.querySelector<HTMLInputElement>('[data-new-file-input="true"]')!
    input.value = 'Canceled'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    await nextTick()
    click(el, 'cancel-note')
    await nextTick()
    expect(el.querySelector('[data-modal="new-file"]')).toBeNull()
    expect(invoke).not.toHaveBeenCalledWith('write_text_file', expect.anything())
    click(el, 'create-note')
    await nextTick()
    expect(el.querySelector<HTMLInputElement>('[data-new-file-input="true"]')?.value).toBe('')
  })
})
