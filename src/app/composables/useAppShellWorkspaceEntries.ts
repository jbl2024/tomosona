import { computed, nextTick, ref, watch, type Ref } from 'vue'
import { buildNewNoteTemplateItems } from '../lib/newNoteTemplates'

/**
 * Owns workspace entry forms, their modal lifecycle, validation and async submissions.
 * Filesystem and navigation remain injected; the shared modal controller owns focus restoration.
 */

/** Read-only workspace context consumed by entry forms. */
export type AppShellWorkspaceEntriesStatePort = {
  workingFolderPath: Readonly<Ref<string>>
  activeFilePath: Readonly<Ref<string>>
  allWorkspaceFiles: Readonly<Ref<string[]>>
}

/** Groups document/path helpers used by shell entry flows. */
export type AppShellWorkspaceEntriesDocumentPort = {
  normalizeRelativeNotePath: (value: string) => string | null
  hasForbiddenEntryNameChars: (name: string) => boolean
  isReservedEntryName: (name: string) => boolean
  parentPrefixForModal: (parentPath: string, workspaceRoot: string) => string
  parseIsoDateInput: (value: string) => string | null
}

/** Filesystem and navigation APIs used by shell entry flows. */
export type AppShellWorkspaceEntriesFsPort = {
  listChildren: (path: string) => Promise<Array<{ name: string; is_dir: boolean }>>
  pathExists: (path: string) => Promise<boolean>
  createEntry: (parentPath: string, name: string, kind: 'file' | 'folder', conflict: 'fail' | 'rename') => Promise<string>
  ensureParentFolders: (path: string) => Promise<void>
  readTextFile: (path: string) => Promise<string>
  writeTextFile: (path: string, content: string) => Promise<void>
  openTabWithAutosave: (path: string, options?: { recordHistory?: boolean; targetPaneId?: string; revealInTargetPane?: boolean }) => Promise<boolean>
  upsertWorkspaceFilePath: (path: string) => void
  openDailyNote: (date: string) => Promise<boolean>
}

/** Focus and date inputs used by the workspace entry modal lifecycle. */
export type AppShellWorkspaceEntriesUiPort = {
  rememberFocusBeforeModalOpen: () => void
  restoreFocusAfterModalClose: () => void
  focusNewFileInput: () => void
  focusNewFolderInput: () => void
  focusOpenDateInput: () => void
  currentIsoDate: () => string
}

/** Declares the dependencies required by the shell workspace entry controller. */
export type UseAppShellWorkspaceEntriesOptions = {
  statePort: AppShellWorkspaceEntriesStatePort
  documentPort: AppShellWorkspaceEntriesDocumentPort
  fsPort: AppShellWorkspaceEntriesFsPort
  uiPort: AppShellWorkspaceEntriesUiPort
}

/**
 * Owns shell workflows for new-file, new-folder, and open-date entry forms.
 *
 * Boundaries:
 * - Handles shell form wiring, prefix suggestions, and validation.
 * - Delegates actual persistence/navigation to injected public APIs.
 * Failed submissions keep the form open; validation and IO errors stay in its error ref.
 */
export function useAppShellWorkspaceEntries(options: UseAppShellWorkspaceEntriesOptions) {
  const state = {
    ...options.statePort,
    newFileModalVisible: ref(false),
    newFilePathInput: ref(''),
    newFileModalError: ref(''),
    newFileTemplatePath: ref(''),
    newFolderModalVisible: ref(false),
    newFolderPathInput: ref(''),
    newFolderModalError: ref(''),
    openDateModalVisible: ref(false),
    openDateInput: ref(''),
    openDateModalError: ref(''),
  }
  const newFileTemplateItems = computed(() => buildNewNoteTemplateItems({
    workspaceRoot: state.workingFolderPath.value,
    allWorkspaceFiles: state.allWorkspaceFiles.value
  }))

  function closeWithFocusRestore(assign: () => void) {
    assign()
    void nextTick(() => options.uiPort.restoreFocusAfterModalClose())
  }

  function onDateOrPathInputKeydown(event: KeyboardEvent, onEscape: () => void, onEnter: () => Promise<boolean>) {
    if (event.metaKey && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      event.stopPropagation()
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      onEscape()
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      event.stopPropagation()
      void onEnter()
    }
  }

  async function openNewFileModal(prefill = '') {
    options.uiPort.rememberFocusBeforeModalOpen()
    state.newFilePathInput.value = prefill
    state.newFileModalError.value = ''
    state.newFileTemplatePath.value = ''
    state.newFileModalVisible.value = true
    await nextTick()
    options.uiPort.focusNewFileInput()
  }

  function closeNewFileModal() {
    closeWithFocusRestore(() => {
      state.newFileModalVisible.value = false
      state.newFilePathInput.value = ''
      state.newFileModalError.value = ''
      state.newFileTemplatePath.value = ''
    })
  }

  async function openNewFolderModal(prefill = '') {
    options.uiPort.rememberFocusBeforeModalOpen()
    state.newFolderPathInput.value = prefill
    state.newFolderModalError.value = ''
    state.newFolderModalVisible.value = true
    await nextTick()
    options.uiPort.focusNewFolderInput()
  }

  function closeNewFolderModal() {
    closeWithFocusRestore(() => {
      state.newFolderModalVisible.value = false
      state.newFolderPathInput.value = ''
      state.newFolderModalError.value = ''
    })
  }

  async function openOpenDateModal() {
    options.uiPort.rememberFocusBeforeModalOpen()
    state.openDateInput.value = options.uiPort.currentIsoDate()
    state.openDateModalError.value = ''
    state.openDateModalVisible.value = true
    await nextTick()
    options.uiPort.focusOpenDateInput()
  }

  function closeOpenDateModal() {
    closeWithFocusRestore(() => {
      state.openDateModalVisible.value = false
      state.openDateInput.value = ''
      state.openDateModalError.value = ''
    })
  }

  function onNewFileInputKeydown(event: KeyboardEvent) {
    onDateOrPathInputKeydown(event, closeNewFileModal, submitNewFileFromModal)
  }

  function onNewFolderInputKeydown(event: KeyboardEvent) {
    onDateOrPathInputKeydown(event, closeNewFolderModal, submitNewFolderFromModal)
  }

  function onOpenDateInputKeydown(event: KeyboardEvent) {
    onDateOrPathInputKeydown(event, closeOpenDateModal, submitOpenDateFromModal)
  }

  watch(state.newFilePathInput, () => {
    if (state.newFileModalError.value) {
      state.newFileModalError.value = ''
    }
  })

  watch(state.newFolderPathInput, () => {
    if (state.newFolderModalError.value) {
      state.newFolderModalError.value = ''
    }
  })

  watch(state.openDateInput, () => {
    if (state.openDateModalError.value) {
      state.openDateModalError.value = ''
    }
  })

  async function suggestedNotePathPrefix(): Promise<string> {
    const root = state.workingFolderPath.value
    if (!root) return ''

    try {
      const rootChildren = await options.fsPort.listChildren(root)
      if (rootChildren.some((entry) => entry.is_dir && entry.name.toLowerCase() === 'notes')) {
        return 'notes/'
      }
    } catch {
      // Fall back to active path below.
    }

    const activePath = state.activeFilePath.value
    // Strip the filename: /vault/notes/today.md becomes /vault/notes.
    if (!activePath) return ''
    return options.documentPort.parentPrefixForModal(activePath.replace(/\/[^/]+$/, ''), root)
  }

  async function createNewFileFromPalette() {
    const prefill = await suggestedNotePathPrefix()
    await openNewFileModal(prefill)
    return true
  }

  async function createNewFileFromActiveDirectory() {
    const root = state.workingFolderPath.value
    const activePath = state.activeFilePath.value
    const prefill = root && activePath
      ? options.documentPort.parentPrefixForModal(activePath.replace(/\/[^/]+$/, ''), root)
      : ''
    await openNewFileModal(prefill)
    return true
  }

  async function openSpecificDateNote() {
    await openOpenDateModal()
    return true
  }

  async function ensureParentDirectoriesForRelativePath(relativePath: string): Promise<string> {
    const root = state.workingFolderPath.value
    if (!root) {
      throw new Error('Working folder is not set.')
    }

    const parts = relativePath.split('/').filter(Boolean)
    if (parts.length <= 1) return root

    let current = root
    for (const segment of parts.slice(0, -1)) {
      const next = `${current}/${segment}`
      const exists = await options.fsPort.pathExists(next)
      if (!exists) {
        await options.fsPort.createEntry(current, segment, 'folder', 'fail')
      }
      current = next
    }

    return current
  }

  function onExplorerRequestCreate(payload: { parentPath: string; entryKind: 'file' | 'folder' }) {
    const prefill = options.documentPort.parentPrefixForModal(payload.parentPath, state.workingFolderPath.value)
    if (payload.entryKind === 'folder') {
      void openNewFolderModal(prefill)
      return
    }
    void openNewFileModal(prefill)
  }

  async function submitNewFileFromModal() {
    const root = state.workingFolderPath.value
    if (!root) {
      state.newFileModalError.value = 'Working folder is not set.'
      return false
    }

    const normalized = options.documentPort.normalizeRelativeNotePath(state.newFilePathInput.value)
    if (!normalized || normalized.endsWith('/')) {
      state.newFileModalError.value = 'Invalid file path.'
      return false
    }
    if (normalized.startsWith('../') || normalized === '..') {
      state.newFileModalError.value = 'Path must stay inside the workspace.'
      return false
    }

    const parts = normalized.split('/').filter(Boolean)
    if (parts.some((part) => options.documentPort.hasForbiddenEntryNameChars(part))) {
      state.newFileModalError.value = 'File names cannot include < > : " \\ | ? *'
      return false
    }

    const rawName = parts[parts.length - 1]
    const stem = rawName.replace(/\.(md|markdown)$/i, '')
    if (!stem) {
      state.newFileModalError.value = 'File name is required.'
      return false
    }
    if (options.documentPort.isReservedEntryName(stem)) {
      state.newFileModalError.value = 'That file name is reserved by the OS.'
      return false
    }
    const name = /\.(md|markdown)$/i.test(rawName) ? rawName : `${rawName}.md`
    const relativeWithExt = parts.length > 1 ? `${parts.slice(0, -1).join('/')}/${name}` : name
    const fullPath = `${root}/${relativeWithExt}`
    const templatePath = state.newFileTemplatePath.value.trim()
    let templateContent = ''

    if (templatePath) {
      try {
        templateContent = await options.fsPort.readTextFile(templatePath)
      } catch {
        state.newFileModalError.value = 'Could not read the selected template.'
        return false
      }
    }

    try {
      if (await options.fsPort.pathExists(fullPath)) {
        state.newFileModalError.value = 'A note already exists at that path.'
        return false
      }

      await options.fsPort.ensureParentFolders(fullPath)
      // Without a template, seed the note with a `# <file name>` first line so
      // the title heading sync engages from creation; template content is
      // written verbatim.
      const initialContent = templatePath ? templateContent : `# ${stem}`
      await options.fsPort.writeTextFile(fullPath, initialContent)
      const opened = await options.fsPort.openTabWithAutosave(fullPath)
      if (!opened) return false
      options.fsPort.upsertWorkspaceFilePath(fullPath)
      closeNewFileModal()
      return true
    } catch {
      state.newFileModalError.value = 'Could not create file.'
      return false
    }
  }

  async function submitNewFolderFromModal() {
    const root = state.workingFolderPath.value
    if (!root) {
      state.newFolderModalError.value = 'Working folder is not set.'
      return false
    }

    const normalized = options.documentPort.normalizeRelativeNotePath(state.newFolderPathInput.value)
    if (!normalized || normalized.endsWith('/')) {
      state.newFolderModalError.value = 'Invalid folder path.'
      return false
    }
    if (normalized.startsWith('../') || normalized === '..') {
      state.newFolderModalError.value = 'Path must stay inside the workspace.'
      return false
    }

    const parts = normalized.split('/').filter(Boolean)
    if (parts.some((part) => options.documentPort.hasForbiddenEntryNameChars(part))) {
      state.newFolderModalError.value = 'Folder names cannot include < > : " \\ | ? *'
      return false
    }

    const name = parts[parts.length - 1]
    if (!name) {
      state.newFolderModalError.value = 'Folder name is required.'
      return false
    }
    if (options.documentPort.isReservedEntryName(name)) {
      state.newFolderModalError.value = 'That folder name is reserved by the OS.'
      return false
    }

    try {
      const parentPath = await ensureParentDirectoriesForRelativePath(normalized)
      await options.fsPort.createEntry(parentPath, name, 'folder', 'fail')
      closeNewFolderModal()
      return true
    } catch (err) {
      state.newFolderModalError.value = err instanceof Error ? err.message : 'Could not create folder.'
      return false
    }
  }

  async function submitOpenDateFromModal() {
    const isoDate = options.documentPort.parseIsoDateInput(state.openDateInput.value.trim())
    if (!isoDate) {
      state.openDateModalError.value = 'Invalid date. Use YYYY-MM-DD (example: 2026-02-22).'
      return false
    }
    const opened = await options.fsPort.openDailyNote(isoDate)
    if (!opened) return false
    closeOpenDateModal()
    return true
  }

  return {
    newFileModalVisible: state.newFileModalVisible,
    newFilePathInput: state.newFilePathInput,
    newFileModalError: state.newFileModalError,
    newFileTemplatePath: state.newFileTemplatePath,
    newFolderModalVisible: state.newFolderModalVisible,
    newFolderPathInput: state.newFolderPathInput,
    newFolderModalError: state.newFolderModalError,
    openDateModalVisible: state.openDateModalVisible,
    openDateInput: state.openDateInput,
    openDateModalError: state.openDateModalError,
    newFileTemplateItems,
    openNewFileModal,
    closeNewFileModal,
    openNewFolderModal,
    closeNewFolderModal,
    openOpenDateModal,
    closeOpenDateModal,
    onNewFileInputKeydown,
    onNewFolderInputKeydown,
    onOpenDateInputKeydown,
    createNewFileFromPalette,
    createNewFileFromActiveDirectory,
    openSpecificDateNote,
    ensureParentDirectoriesForRelativePath,
    onExplorerRequestCreate,
    submitNewFileFromModal,
    submitNewFolderFromModal,
    submitOpenDateFromModal
  }
}
