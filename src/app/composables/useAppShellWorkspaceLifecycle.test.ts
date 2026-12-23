import { effectScope, ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useAppShellWorkspaceLifecycle } from './useAppShellWorkspaceLifecycle'

function createLifecycle() {
  const activePaneId = ref('pane-1')

  const shellPort = {
    storageKey: 'tomosona.working-folder.path',
    workingFolderPath: ref(''),
    hasWorkspace: ref(false),
    activeFilePath: ref(''),
    normalizePath: vi.fn((path: string) => path.replace(/\\/g, '/')),
    clearError: vi.fn(),
    notifyError: vi.fn()
  }
  const controllerPort = {
    loadWorkingFolderInternal: vi.fn(async (path: string) => {
      shellPort.workingFolderPath.value = path
      shellPort.hasWorkspace.value = true
      return path
    }),
    closeWorkspaceInternal: vi.fn(async () => {
      shellPort.workingFolderPath.value = ''
      shellPort.hasWorkspace.value = false
    }),
    resetWorkspaceState: vi.fn(),
    applyWorkspaceFsChanges: vi.fn(),
    relayEditorFsChanges: vi.fn(async () => {})
  }
  const uiPort = {
    activePaneId,
    resetToSinglePane: vi.fn(),
    closeAllTabsInPane: vi.fn(),
    findPaneContainingSurface: vi.fn(() => null),
    resetDocumentHistory: vi.fn(),
    resetActiveOutline: vi.fn(),
    resetSearchState: vi.fn(),
    resetWorkspaceRecentState: vi.fn(),
    recordRecentWorkspace: vi.fn(),
    removeRecentWorkspaceEntry: vi.fn(),
    invalidateRecentNotes: vi.fn(),
    removeLaunchpadRecentNote: vi.fn(),
    renameLaunchpadRecentNote: vi.fn(),
    resetInspectorPanels: vi.fn(),
    closeOverflowMenu: vi.fn()
  }
  const favoritesPort = {
    loadFavorites: vi.fn(async () => {}),
    reset: vi.fn(),
    applyWorkspaceFsChanges: vi.fn(),
    renameFavorite: vi.fn(async () => {})
  }
  const fsPort = {
    selectWorkingFolder: vi.fn(async () => '/vault')
  }

  const scope = effectScope()
  const api = scope.run(() => useAppShellWorkspaceLifecycle({
    shellPort,
    controllerPort,
    uiPort,
    favoritesPort,
    fsPort
  }))
  if (!api) throw new Error('Expected workspace lifecycle')

  return {
    api,
    scope,
    shellPort,
    controllerPort,
    uiPort,
    favoritesPort,
    fsPort
  }
}

describe('useAppShellWorkspaceLifecycle', () => {
  afterEach(() => {
    window.localStorage.clear()
  })

  it('resets the old file cache synchronously before a new listing starts', () => {
    const { scope, shellPort, controllerPort } = createLifecycle()
    shellPort.workingFolderPath.value = '/other'
    expect(controllerPort.resetWorkspaceState).toHaveBeenCalledOnce()
    scope.stop()
  })

  it('boots the saved workspace and restores persisted shell state', async () => {
    window.localStorage.setItem('tomosona.working-folder.path', '/vault')
    const { api, scope, controllerPort } = createLifecycle()

    await api.start()

    expect(controllerPort.loadWorkingFolderInternal).toHaveBeenCalledWith('/vault')
    scope.stop()
  })

  it('closes the workspace and resets shell-owned cross-domain state', async () => {
    const { api, scope, shellPort, uiPort, favoritesPort, controllerPort } = createLifecycle()
    shellPort.hasWorkspace.value = true
    shellPort.workingFolderPath.value = '/vault'

    await api.closeWorkspace()

    expect(uiPort.resetToSinglePane).toHaveBeenCalled()
    expect(uiPort.closeAllTabsInPane).toHaveBeenCalledWith('pane-1')
    expect(uiPort.resetSearchState).toHaveBeenCalled()
    expect(uiPort.resetInspectorPanels).toHaveBeenCalled()
    expect(favoritesPort.reset).toHaveBeenCalled()
    expect(controllerPort.closeWorkspaceInternal).toHaveBeenCalled()
    expect(uiPort.closeOverflowMenu).toHaveBeenCalled()
    scope.stop()
  })

  it('removes a recent workspace entry when reopen fails', async () => {
    const { api, scope, controllerPort, uiPort, shellPort } = createLifecycle()
    controllerPort.loadWorkingFolderInternal.mockResolvedValueOnce('')
    shellPort.hasWorkspace.value = false

    await api.openRecentWorkspace('/missing')

    expect(uiPort.removeRecentWorkspaceEntry).toHaveBeenCalledWith('/missing')
    expect(shellPort.notifyError).toHaveBeenCalledWith('Could not reopen that workspace.')
    scope.stop()
  })

  it('opens a selected workspace and reports picker failures safely', async () => {
    const { api, scope, fsPort, controllerPort, shellPort } = createLifecycle()

    expect(await api.onSelectWorkingFolder()).toBe(true)
    expect(fsPort.selectWorkingFolder).toHaveBeenCalled()
    expect(controllerPort.loadWorkingFolderInternal).toHaveBeenCalledWith('/vault')

    fsPort.selectWorkingFolder.mockRejectedValueOnce(new Error('denied'))
    expect(await api.onSelectWorkingFolder()).toBe(false)
    expect(shellPort.notifyError).toHaveBeenCalledWith('denied')
    scope.stop()
  })

  it('closes workspace-specific tabs when the active file belongs to a different root prefix', async () => {
    const { api, scope, shellPort, uiPort } = createLifecycle()
    shellPort.hasWorkspace.value = true
    shellPort.workingFolderPath.value = '/vault2'
    shellPort.activeFilePath.value = '/vault/notes/a.md'

    await api.loadWorkingFolder('/vault2')

    expect(uiPort.resetToSinglePane).toHaveBeenCalled()
    expect(uiPort.closeAllTabsInPane).toHaveBeenCalledWith('pane-1')
    expect(uiPort.resetActiveOutline).toHaveBeenCalled()
    scope.stop()
  })
})
