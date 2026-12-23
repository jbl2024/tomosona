import { effectScope, nextTick, ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useAppShellWorkspaceEntries } from './useAppShellWorkspaceEntries'

const scopes: ReturnType<typeof effectScope>[] = []
afterEach(() => {
  for (const scope of scopes.splice(0)) scope.stop()
})

function createEntries() {
  const statePort = {
    workingFolderPath: ref('/vault'),
    activeFilePath: ref('/vault/current.md'),
    allWorkspaceFiles: ref<string[]>([])
  }
  const documentPort = {
    normalizeRelativeNotePath: vi.fn((value: string) => value.trim().replace(/\\/g, '/')),
    hasForbiddenEntryNameChars: vi.fn((value: string) => /[<>:"\\|?*]/.test(value)),
    isReservedEntryName: vi.fn((value: string) => value.toUpperCase() === 'CON'),
    parentPrefixForModal: vi.fn((parentPath: string, root: string) => parentPath.replace(`${root}/`, '')),
    parseIsoDateInput: vi.fn((value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null)
  }
  const fsPort = {
    listChildren: vi.fn(async () => [{ name: 'notes', is_dir: true }]),
    pathExists: vi.fn(async () => false),
    createEntry: vi.fn(async (parent: string, name: string) => `${parent}/${name}`),
    ensureParentFolders: vi.fn(async () => {}),
    readTextFile: vi.fn(async (_path: string) => ''),
    writeTextFile: vi.fn(async () => {}),
    openTabWithAutosave: vi.fn(async () => true),
    upsertWorkspaceFilePath: vi.fn(),
    openDailyNote: vi.fn(async () => true)
  }
  const uiPort = {
    rememberFocusBeforeModalOpen: vi.fn(),
    restoreFocusAfterModalClose: vi.fn(),
    focusNewFileInput: vi.fn(),
    focusNewFolderInput: vi.fn(),
    focusOpenDateInput: vi.fn(),
    currentIsoDate: () => '2026-03-11'
  }

  const scope = effectScope()
  scopes.push(scope)
  const api = scope.run(() => useAppShellWorkspaceEntries({
    statePort,
    documentPort,
    fsPort,
    uiPort
  }))
  if (!api) throw new Error('Expected workspace entries controller')

  return { api, scope, statePort: { ...statePort, ...api }, documentPort, fsPort, uiPort }
}

describe('useAppShellWorkspaceEntries', () => {
  it('owns note modal focus, cancellation and reset before reopening', async () => {
    const { api, uiPort, fsPort } = createEntries()
    await api.openNewFileModal('notes/')
    expect(uiPort.rememberFocusBeforeModalOpen).toHaveBeenCalledOnce()
    expect(uiPort.focusNewFileInput).toHaveBeenCalledOnce()
    api.newFilePathInput.value = 'draft'
    api.newFileTemplatePath.value = '/vault/_templates/draft.md'
    await nextTick()
    api.newFileModalError.value = 'Previous error'

    const escape = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true })
    api.onNewFileInputKeydown(escape)
    await nextTick()
    expect(escape.defaultPrevented).toBe(true)
    expect(api.newFileModalVisible.value).toBe(false)
    expect(api.newFilePathInput.value).toBe('')
    expect(api.newFileTemplatePath.value).toBe('')
    expect(api.newFileModalError.value).toBe('')
    expect(uiPort.restoreFocusAfterModalClose).toHaveBeenCalledOnce()
    expect(fsPort.writeTextFile).not.toHaveBeenCalled()

    await api.openNewFileModal('projects/')
    expect(api.newFileModalVisible.value).toBe(true)
    expect(api.newFilePathInput.value).toBe('projects/')
  })

  it('keeps the form open after a write failure and allows a corrected submission', async () => {
    const { api, fsPort } = createEntries()
    await api.openNewFileModal('first')
    fsPort.writeTextFile.mockRejectedValueOnce(new Error('Permission denied'))
    expect(await api.submitNewFileFromModal()).toBe(false)
    expect(api.newFileModalVisible.value).toBe(true)
    expect(api.newFileModalError.value).toBe('Could not create file.')
    expect(fsPort.openTabWithAutosave).not.toHaveBeenCalled()

    api.newFilePathInput.value = 'second'
    await nextTick()
    expect(api.newFileModalError.value).toBe('')
    expect(await api.submitNewFileFromModal()).toBe(true)
    expect(fsPort.writeTextFile).toHaveBeenLastCalledWith('/vault/second.md', '# second')
    expect(api.newFileModalVisible.value).toBe(false)
  })

  it('does not overwrite an existing note or close the form when navigation fails', async () => {
    const { api, fsPort } = createEntries()
    await api.openNewFileModal('existing')
    fsPort.pathExists.mockResolvedValueOnce(true)
    expect(await api.submitNewFileFromModal()).toBe(false)
    expect(api.newFileModalError.value).toBe('A note already exists at that path.')
    expect(fsPort.writeTextFile).not.toHaveBeenCalled()

    api.newFilePathInput.value = 'another'
    await nextTick()
    fsPort.openTabWithAutosave.mockResolvedValueOnce(false)
    expect(await api.submitNewFileFromModal()).toBe(false)
    expect(api.newFileModalVisible.value).toBe(true)
    expect(fsPort.upsertWorkspaceFilePath).not.toHaveBeenCalled()
  })

  it('submits on Enter while preserving the system history shortcut', async () => {
    const { api, fsPort } = createEntries()
    await api.openNewFileModal('keyboard')
    const history = new KeyboardEvent('keydown', { key: 'ArrowLeft', metaKey: true, cancelable: true })
    api.onNewFileInputKeydown(history)
    expect(history.defaultPrevented).toBe(false)
    expect(fsPort.writeTextFile).not.toHaveBeenCalled()
    expect(api.newFileModalVisible.value).toBe(true)

    const enter = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true })
    api.onNewFileInputKeydown(enter)
    await vi.waitFor(() => expect(api.newFileModalVisible.value).toBe(false))
    expect(enter.defaultPrevented).toBe(true)
    expect(fsPort.writeTextFile).toHaveBeenCalledWith('/vault/keyboard.md', '# keyboard')
  })

  it('keeps instances independent and derives template choices from workspace files', () => {
    const first = createEntries()
    const second = createEntries()
    first.api.newFilePathInput.value = 'only-first'
    expect(second.api.newFilePathInput.value).toBe('')
    first.statePort.allWorkspaceFiles.value = ['/vault/_templates/meeting.md']
    expect(first.api.newFileTemplateItems.value.some((item) => item.path === '/vault/_templates/meeting.md')).toBe(true)
    first.statePort.workingFolderPath.value = '/other'
    expect(first.api.newFileTemplateItems.value.some((item) => item.path === '/vault/_templates/meeting.md')).toBe(false)
  })

  it('owns folder and date modal resets, focus and failed submissions', async () => {
    const { api, uiPort, fsPort } = createEntries()
    await api.openNewFolderModal('projects/new')
    expect(uiPort.focusNewFolderInput).toHaveBeenCalledOnce()
    fsPort.createEntry.mockRejectedValueOnce(new Error('Folder unavailable'))
    expect(await api.submitNewFolderFromModal()).toBe(false)
    expect(api.newFolderModalVisible.value).toBe(true)
    expect(api.newFolderModalError.value).toBe('Folder unavailable')
    api.newFolderPathInput.value = 'retry'
    await nextTick()
    expect(api.newFolderModalError.value).toBe('')
    expect(await api.submitNewFolderFromModal()).toBe(true)
    expect(api.newFolderModalVisible.value).toBe(false)
    expect(api.newFolderPathInput.value).toBe('')

    await api.openSpecificDateNote()
    expect(uiPort.focusOpenDateInput).toHaveBeenCalledOnce()
    expect(api.openDateInput.value).toBe('2026-03-11')
    fsPort.openDailyNote.mockResolvedValueOnce(false)
    expect(await api.submitOpenDateFromModal()).toBe(false)
    expect(api.openDateModalVisible.value).toBe(true)
    api.onOpenDateInputKeydown(new KeyboardEvent('keydown', { key: 'Escape' }))
    await nextTick()
    expect(api.openDateModalVisible.value).toBe(false)
    expect(api.openDateInput.value).toBe('')
  })

  it('suggests a notes/ prefix when opening a new file from the palette', async () => {
    const { api, scope } = createEntries()

    expect(await api.createNewFileFromPalette()).toBe(true)
    expect(api.newFilePathInput.value).toBe('notes/')
    expect(api.newFileModalVisible.value).toBe(true)
    scope.stop()
  })

  it('prefills the active note directory when opening a new file from the keyboard shortcut', async () => {
    const { api, scope, statePort, documentPort } = createEntries()
    statePort.activeFilePath.value = '/vault/test/foo.md'
    await nextTick()
    documentPort.parentPrefixForModal.mockReturnValue('test/')

    expect(await api.createNewFileFromActiveDirectory()).toBe(true)

    expect(documentPort.parentPrefixForModal).toHaveBeenCalledWith('/vault/test', '/vault')
    expect(api.newFilePathInput.value).toBe('test/')
    expect(api.newFileModalVisible.value).toBe(true)
    scope.stop()
  })

  it('opens the correct modal prefill from explorer create requests', () => {
    const { api, scope } = createEntries()

    api.onExplorerRequestCreate({ parentPath: '/vault/projects', entryKind: 'folder' })
    api.onExplorerRequestCreate({ parentPath: '/vault/projects', entryKind: 'file' })

    expect(api.newFolderPathInput.value).toBe('projects')
    expect(api.newFolderModalVisible.value).toBe(true)
    expect(api.newFilePathInput.value).toBe('projects')
    expect(api.newFileModalVisible.value).toBe(true)
    scope.stop()
  })

  it('validates and creates a new markdown file seeded with its title heading', async () => {
    const { api, scope, statePort, fsPort } = createEntries()
    await api.openNewFileModal()
    statePort.newFilePathInput.value = 'ideas/today'
    await nextTick()

    expect(await api.submitNewFileFromModal()).toBe(true)
    expect(fsPort.ensureParentFolders).toHaveBeenCalledWith('/vault/ideas/today.md')
    expect(fsPort.writeTextFile).toHaveBeenCalledWith('/vault/ideas/today.md', '# today')
    expect(fsPort.openTabWithAutosave).toHaveBeenCalledWith('/vault/ideas/today.md')
    expect(api.newFileModalVisible.value).toBe(false)
    expect(api.newFilePathInput.value).toBe('')
    scope.stop()
  })

  it('copies template content when a template is selected', async () => {
    const { api, scope, statePort, fsPort } = createEntries()
    statePort.newFilePathInput.value = 'meetings/weekly'
    await nextTick()
    statePort.newFileTemplatePath.value = '/vault/_templates/meetings/regular.md'
    await nextTick()
    fsPort.readTextFile = vi.fn(async (path: string) => {
      if (path === '/vault/_templates/meetings/regular.md') {
        return '# Weekly meeting\n'
      }
      return ''
    })

    expect(await api.submitNewFileFromModal()).toBe(true)
    expect(fsPort.readTextFile).toHaveBeenCalledWith('/vault/_templates/meetings/regular.md')
    expect(fsPort.writeTextFile).toHaveBeenCalledWith('/vault/meetings/weekly.md', '# Weekly meeting\n')
    expect(fsPort.openTabWithAutosave).toHaveBeenCalledWith('/vault/meetings/weekly.md')
    scope.stop()
  })

  it('fails cleanly when the selected template cannot be read', async () => {
    const { api, scope, statePort, fsPort } = createEntries()
    statePort.newFilePathInput.value = 'ideas/template-fail'
    await nextTick()
    statePort.newFileTemplatePath.value = '/vault/_templates/missing.md'
    await nextTick()
    fsPort.readTextFile = vi.fn(async () => {
      throw new Error('missing template')
    })

    expect(await api.submitNewFileFromModal()).toBe(false)
    expect(statePort.newFileModalError.value).toBe('Could not read the selected template.')
    expect(fsPort.writeTextFile).not.toHaveBeenCalled()
    scope.stop()
  })

  it('rejects invalid folder paths and reserved names', async () => {
    const { api, scope, statePort } = createEntries()
    statePort.newFolderPathInput.value = '../bad'
    await nextTick()
    expect(await api.submitNewFolderFromModal()).toBe(false)
    expect(statePort.newFolderModalError.value).toContain('inside the workspace')

    statePort.newFolderPathInput.value = 'CON'
    await nextTick()
    expect(await api.submitNewFolderFromModal()).toBe(false)
    expect(statePort.newFolderModalError.value).toContain('reserved')
    scope.stop()
  })

  it('opens a valid specific date and closes the modal', async () => {
    const { api, scope, statePort, fsPort } = createEntries()
    await api.openSpecificDateNote()
    statePort.openDateInput.value = '2026-03-11'
    await nextTick()

    expect(await api.submitOpenDateFromModal()).toBe(true)
    expect(fsPort.openDailyNote).toHaveBeenCalledWith('2026-03-11')
    expect(api.openDateModalVisible.value).toBe(false)
    scope.stop()
  })
})
