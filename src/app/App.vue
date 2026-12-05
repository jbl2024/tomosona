<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import EditorPaneGrid, { type EditorPaneGridExposed } from './components/panes/EditorPaneGrid.vue'
import AppShellChromeSurface, { type AppShellChromeSurfaceExposed } from './components/app/AppShellChromeSurface.vue'
import AppShellWorkspaceSurface, { type AppShellWorkspaceSurfaceExposed } from './components/app/AppShellWorkspaceSurface.vue'
import WorkspaceStatusBar from './components/app/WorkspaceStatusBar.vue'
import AppShellOverlays from './components/app/AppShellOverlays.vue'
import PagePasswordDialog from '../shared/components/ui/PagePasswordDialog.vue'
import { usePagePasswordPrompt } from '../shared/composables/usePagePasswordPrompt'
import { pageProtectionStatus } from '../shared/api/pageProtectionApi'
import { usePageProtectionActions } from './composables/usePageProtectionActions'
// Loaded on first terminal open: keeps the xterm emulator out of the startup bundle.
type IntegratedTerminalPanelExposed = { focus: () => void }
const IntegratedTerminalPanel = defineAsyncComponent(() => import('./components/app/IntegratedTerminalPanel.vue'))
import { useDocumentHistory } from '../domains/editor/composables/useDocumentHistory'
import {
  clearWorkingFolder,
  createEntry,
  listChildren,
  listMarkdownFiles,
  listWorkspaceFiles,
  pathExists,
  readFileMetadata,
  readTextFile,
  renameEntry,
  openPathExternal,
  revealInFileManager,
  setWorkingFolder,
  selectWorkingFolder,
  isTextFile,
  moveEntry,
  writeTextFile,
} from '../shared/api/workspaceApi'
import { convertMarkdownToDocx } from '../shared/api/docxConversionApi'
import { writeClipboardText } from '../shared/api/clipboardApi'
import {
  addFavorite,
  listFavorites,
  removeFavorite,
  renameFavorite,
} from '../shared/api/favoritesApi'
import { moveNoteHistoryEntries } from '../shared/api/noteHistoryApi'
import {
  ftsSearch,
  initDb,
  readIndexLogs,
  readIndexOverviewStats,
  readPropertyTypeSchema,
  rebuildWorkspaceIndex,
  removeMarkdownFileFromIndex,
  requestIndexCancel,
  reindexMarkdownFileLexical,
  updateWikilinksForPathMoves,
  updateWikilinksForRename,
  writePropertyTypeSchema
} from '../shared/api/indexApi'
import type { WorkspaceFsChange } from '../shared/api/apiTypes'
import { parseSearchSnippet } from '../shared/lib/searchSnippets'
import { type SearchMode } from '../shared/lib/searchMode'
import { hasActiveTextSelectionInEditor, shouldBlockGlobalShortcutsFromTarget } from '../shared/lib/shortcutTargets'
import { EMPTY_PALETTE_CONTEXT, type PaletteContextSnapshot } from './lib/paletteContext'
import {
  dailyNotePath,
  formatIsoDate,
  formatTimestamp,
  isIsoDate,
  isMarkdownPath,
  normalizePath,
  normalizePathKey,
  normalizeRelativeNotePath,
  parseIsoDateInput,
  sanitizeRelativePath
} from './lib/appShellPaths'
import { readJournalFolder } from './lib/journalFolder'
import {
  extractHeadingsFromMarkdown,
  hasForbiddenEntryNameChars,
  isReservedEntryName,
  noteLinkToken,
  noteTitleFromPath,
  parentPrefixForModal,
  resolveExistingWikilinkPath,
} from './lib/appShellDocuments'
import { buildNewNoteTemplateItems } from './lib/newNoteTemplates'
import { formatDurationMs } from './lib/indexActivity'
import {
  basenameLabel,
  buildMetadataRows,
  buildShortcutSections,
  buildSystemThemeLabel,
  buildThemePickerItems,
  formatRelativeTime
} from './lib/appShellPresentation'
import {
  readPersistedCommandUsage,
  readPersistedMultiPaneLayout,
  persistCommandUsage,
  type CommandUsage
} from './lib/appShellPersistence'
import {
  readRecentWorkspaces,
  removeRecentWorkspace,
  upsertRecentWorkspace
} from './lib/recentWorkspaces'
import {
  readRecentNotes,
  removeRecentNote,
  renameRecentNote,
  upsertRecentNote,
  writeRecentNotes
} from './lib/recentNotes'
import { useAppIndexingController } from './composables/useAppIndexingController'
import { useWorkspaceMutationEffects } from './composables/useWorkspaceMutationEffects'
import {
  useAppNavigationController,
  type HomeHistorySnapshot
} from './composables/useAppNavigationController'
import { usePaneReadingPositions } from './composables/usePaneReadingPositions'
import {
  buildHomeHistorySnapshot,
  homeHistoryLabel,
  homeSnapshotStateKey,
  readHomeHistorySnapshot,
} from './lib/appNavigationHistory'
import { useAppShellHistoryUi } from './composables/useAppShellHistoryUi'
import { useAppShellModalInteractions } from './composables/useAppShellModalInteractions'
import { useAppShellCommands } from './composables/useAppShellCommands'
import { useAppShellKeyboard } from './composables/useAppShellKeyboard'
import { useAppShellLaunchpad } from './composables/useAppShellLaunchpad'
import { PALETTE_ACTION_PRIORITY, useAppShellPaletteActions } from './composables/useAppShellPaletteActions'
import { useAppShellEntryActions } from './composables/useAppShellEntryActions'
import { useAppShellModals } from './composables/useAppShellModals'
import { useAppShellOpenFlow, type RefreshBacklinksOptions } from './composables/useAppShellOpenFlow'
import { useAppShellPersistence } from './composables/useAppShellPersistence'
import { useAppShellChromeRuntime } from './composables/useAppShellChromeRuntime'
import { useAppShellRuntimeLifecycle } from './composables/useAppShellRuntimeLifecycle'
import { useAppShellSearch } from './composables/useAppShellSearch'
import { useAppShellWorkspaceEntries } from './composables/useAppShellWorkspaceEntries'
import { useAppShellWorkspaceLifecycle } from './composables/useAppShellWorkspaceLifecycle'
import { useAppShellWorkspaceSetup } from './composables/useAppShellWorkspaceSetup'
import { useAppShellWorkspaceRouting } from './composables/useAppShellWorkspaceRouting'
import { useAppModalController } from './composables/useAppModalController'
import { useAppNotePersistence } from './composables/useAppNotePersistence'
import { useAppShellRootWorkflow } from './composables/useAppShellRootWorkflow'
import { useAppShellViewModels } from './composables/useAppShellViewModels'
import { useAppShellConstitutedContextActions } from './composables/useAppShellConstitutedContextActions'
import { useAppShellPaneRuntime } from './composables/useAppShellPaneRuntime'
import { useAppQuickOpen, type PaletteOpenTarget, type PaletteResult, type PaletteTabActionId, type QuickOpenTabMenu } from './composables/useAppQuickOpen'
import { useAppTheme } from './composables/useAppTheme'
import { useAppSpellcheckPreference } from './composables/useAppSpellcheckPreference'
import { useAppEditorPreferences } from './composables/useAppEditorPreferences'
import { useAppEditorRulerPreference } from './composables/useAppEditorRulerPreference'
import { useAppTerminalPreferences } from './composables/useAppTerminalPreferences'
import {
  resolveActiveEditorSignalSummary,
  type EditorSignalDirection,
  type EditorSignalKind,
  type EditorSignalSummary
} from '../domains/editor/lib/editorSignals'
import { useAppWorkspaceController } from './composables/useAppWorkspaceController'
import { useEditorState } from '../domains/editor/composables/useEditorState'
import { useConstitutedContext } from '../domains/editor/composables/useConstitutedContext'
import { useFilesystemState } from './composables/useFilesystemState'
import { useWorkspaceState } from './composables/useWorkspaceState'
import { useFavoritesController } from '../domains/favorites/composables/useFavoritesController'
import { applyDeferredPathMovesLocally, applyImmediatePathMovesLocally } from './lib/appShellPathMoveEffects'
import { clearEditorStatusForPaths as clearEditorStatusForPathsInPane, documentPathsForPane } from './lib/appShellPane'
import {
  createInitialLayout,
  useMultiPaneWorkspaceState
} from './composables/useMultiPaneWorkspaceState'
import packageJson from '../../package.json'

type EditorViewExposed = EditorPaneGridExposed

type ExplorerTreeExposed = AppShellWorkspaceSurfaceExposed

type VirtualDoc = {
  content: string
  titleLine: string
}

type PropertyPreviewRow = {
  key: string
  value: string
}

// Top-level shell persistence lives here so App stays the single assembly point
// for workspace restore and cross-session UI state.
const THEME_STORAGE_KEY = 'tomosona.theme.preference'
const WORKING_FOLDER_STORAGE_KEY = 'tomosona.working-folder.path'
const EDITOR_ZOOM_STORAGE_KEY = 'tomosona:editor:zoom'
const RECENT_WORKSPACES_STORAGE_KEY = 'tomosona:recent-workspaces'
const MULTI_PANE_STORAGE_KEY = 'tomosona:editor:multi-pane'
const COMMAND_USAGE_STORAGE_KEY = 'tomosona:palette:command-usage'
const VIEW_MODE_STORAGE_KEY = 'tomosona:view:active'

const workspace = useWorkspaceState()
const editorState = useEditorState()
const filesystem = useFilesystemState()
const documentHistory = useDocumentHistory()
const {
  themePreference,
  availableThemes,
  activeTheme,
  activeColorScheme,
  applyTheme,
  applyThemePreview,
  loadThemePreference,
  persistThemePreference,
  setThemePreference,
  onSystemThemeChanged
} = useAppTheme({ storageKey: THEME_STORAGE_KEY })
const {
  terminalPreferences,
  loadTerminalPreferences,
  setTerminalPreferences,
  resetTerminalPreferences
} = useAppTerminalPreferences()
loadTerminalPreferences()
const {
  editorPreferences,
  loadEditorPreferences,
  setEditorPreferences,
  resetEditorPreferences
} = useAppEditorPreferences()
loadEditorPreferences()
const {
  spellcheckEnabled,
  loadSpellcheckPreference,
  toggleSpellcheckEnabled
} = useAppSpellcheckPreference()
const {
  editorRulerVisible,
  loadEditorRulerPreference,
  toggleEditorRulerVisible
} = useAppEditorRulerPreference()
loadEditorRulerPreference()
const isMacOs = typeof navigator !== 'undefined' && /(Mac|iPhone|iPad|iPod)/i.test(navigator.platform || navigator.userAgent)

const quickOpenVisible = ref(false)
const terminalVisible = ref(false)
const terminalPanel = ref<IntegratedTerminalPanelExposed | null>(null)
const quickOpenQuery = ref('')
const quickOpenActiveIndex = ref(0)
const themePickerVisible = ref(false)
const themePickerQuery = ref('')
const themePickerActiveIndex = ref(0)
const themePickerHasPreview = ref(false)
const settingsModalVisible = ref(false)
const editorRef = ref<EditorViewExposed | null>(null)
const explorerRef = ref<ExplorerTreeExposed | null>(null)
const topbarRef = ref<AppShellChromeSurfaceExposed | null>(null)
const propertiesPreview = ref<PropertyPreviewRow[]>([])
const propertyParseErrorCount = ref(0)
const virtualDocs = ref<Record<string, VirtualDoc>>({})
const overflowMenuOpen = ref(false)
const closeOverflowMenu = () => {
  overflowMenuOpen.value = false
}
const editorZoom = ref(1)
const newFileModalVisible = ref(false)
const newFilePathInput = ref('')
const newFileModalError = ref('')
const newFileTemplatePath = ref('')
const newFolderModalVisible = ref(false)
const newFolderPathInput = ref('')
const newFolderModalError = ref('')
const openDateModalVisible = ref(false)
const openDateInput = ref('')
const openDateModalError = ref('')
const spellcheckDictionaryModalVisible = ref(false)
const designSystemDebugVisible = ref(false)
const shortcutsModalVisible = ref(false)
const aboutModalVisible = ref(false)
const workspaceSetupWizardVisible = ref(false)
const workspaceSetupWizardBusy = ref(false)
const shortcutsFilterQuery = ref('')

function openIntegratedTerminal() {
  if (!filesystem.hasWorkspace.value) {
    filesystem.notifyInfo('Open a workspace before starting the terminal.')
    return false
  }
  terminalVisible.value = true
  void nextTick(() => terminalPanel.value?.focus())
  return true
}

function closeIntegratedTerminal() {
  terminalVisible.value = false
}
const persistedMultiPane = readPersistedMultiPaneLayout(MULTI_PANE_STORAGE_KEY)
const multiPane = useMultiPaneWorkspaceState(persistedMultiPane ?? createInitialLayout(), {
  // The pane releasing the tab stashes the document's caret and scroll right
  // before the layout mutation; the receiving pane consumes them on load.
  captureDocumentViewState: (paneId, path) => {
    editorRef.value?.capturePaneDocumentViewState(paneId, path)
  },
  // The receiving surface may still be mounting, and the editor queues the
  // request until the moved document finishes loading, so the caret lands at
  // the restored position once the content is committed.
  focusDocumentInPane: (paneId) => {
    void nextTick(() => editorRef.value?.focusPaneEditor(paneId))
  }
})
const editorSignalSummariesByPane = ref<Record<string, EditorSignalSummary>>({})
const shellPersistence = useAppShellPersistence({
  theme: {
    themePreference,
    loadThemePreference,
    persistThemePreference,
    applyTheme
  },
  workspace: {
    sidebarMode: workspace.sidebarMode,
  },
  layout: multiPane.layout,
  editorZoom,
  storageKeys: {
    sidebarMode: VIEW_MODE_STORAGE_KEY,
    editorZoom: EDITOR_ZOOM_STORAGE_KEY,
    multiPane: MULTI_PANE_STORAGE_KEY
  }
})
const showDebugTools = import.meta.env.DEV
const appVersion = packageJson.version
let shellOpenFlow: ReturnType<typeof useAppShellOpenFlow> | null = null

const paneCount = computed(() => Object.keys(multiPane.layout.value.panesById).length)
const activeFilePath = computed(() => multiPane.getActiveDocumentPath())
const activeEditorSignalSummary = computed(() => {
  return resolveActiveEditorSignalSummary(
    editorSignalSummariesByPane.value,
    multiPane.layout.value.activePaneId,
    activeFilePath.value
  )
})
const activeStatus = computed(() => editorState.getStatus(activeFilePath.value))
const activeNoteTitle = computed(() => activeFilePath.value ? noteTitleFromPath(activeFilePath.value) : 'No active note')
const activeNoteSourceToggleLabel = computed(() => {
  if (!activeFilePath.value || !isMarkdownPath(activeFilePath.value)) return ''
  return editorRef.value?.isActiveEditorSourceSurface?.() ? 'Switch to rich editor' : 'Edit raw text'
})
const activeStateLabel = computed(() => (
  activeStatus.value.saving
    ? 'saving'
    : virtualDocs.value[activeFilePath.value]
      ? 'unsaved'
      : activeStatus.value.dirty
        ? 'editing'
        : 'saved'
))

function onEditorSignalSummary(payload: { paneId: string; summary: EditorSignalSummary }) {
  editorSignalSummariesByPane.value = {
    ...editorSignalSummariesByPane.value,
    [payload.paneId]: payload.summary
  }
}

function navigateActiveEditorSignal(kind: EditorSignalKind, direction: EditorSignalDirection) {
  editorRef.value?.navigateSignal(kind, direction)
}
const constitutedContext = useConstitutedContext({
  resolveItem: (path) => ({
    path,
    title: noteTitleFromPath(path)
  })
})
const contextActionLoading = ref(false)
const workspaceControllerShellPort = {
  workingFolderPath: filesystem.workingFolderPath,
  hasWorkspace: filesystem.hasWorkspace,
  activeFilePath,
  indexingState: filesystem.indexingState,
  errorMessage: filesystem.errorMessage,
  selectedCount: filesystem.selectedCount,
  storageKey: WORKING_FOLDER_STORAGE_KEY,
  setWorkspacePath: (path: string) => filesystem.setWorkspacePath(path),
  clearWorkspacePath: () => filesystem.clearWorkspacePath(),
  resetIndexingState: () => indexing.resetIndexingState()
}

const workspaceControllerFsPort = {
  setWorkingFolder,
  clearWorkingFolder,
  initDb,
  readFileMetadata,
  pathExists,
  listMarkdownFiles,
  listWorkspaceFiles,
  createEntry,
  writeTextFile
}

/**
 * Daily-note path for a workspace, honoring its journal-folder preference.
 *
 * Every shell port that resolves a daily note goes through this wrapper so the
 * palette, quick open and the explorer journal view agree on one location.
 */
const workspaceDailyNotePath = (root: string, date: string) => dailyNotePath(root, date, readJournalFolder(root))

const workspaceControllerDocumentPort = {
  readPropertyTypeSchema,
  writePropertyTypeSchema,
  normalizePath,
  normalizePathKey,
  isMarkdownPath,
  isIsoDate,
  dailyNotePath: workspaceDailyNotePath
}

const workspaceControllerEffectsPort = {
  enqueueMarkdownReindex: (path: string) => indexing.enqueueMarkdownReindex(path),
  removeMarkdownFromIndexInBackground: (path: string) => indexing.removeMarkdownFromIndexInBackground(path),
}

const workspaceController = useAppWorkspaceController({
  workspaceShellPort: workspaceControllerShellPort,
  workspaceFsPort: workspaceControllerFsPort,
  workspaceDocumentPort: workspaceControllerDocumentPort,
  workspaceEffectsPort: workspaceControllerEffectsPort
})
const {
  allWorkspaceFiles,
  loadingAllFiles,
  activeFileMetadata,
  toRelativePath,
  resetWorkspaceState,
  upsertWorkspaceFilePath,
  replaceWorkspaceFilePath,
  refreshActiveFileMetadata,
  ensureParentFolders,
  loadAllFiles,
  openDailyNote,
  loadWikilinkTargets,
  loadPropertyTypeSchema,
  savePropertyTypeSchema,
  applyWorkspaceFsChanges,
  closeWorkspace: closeWorkspaceInternal,
  loadWorkingFolder: loadWorkingFolderInternal
} = workspaceController
const newFileTemplateItems = computed(() =>
  buildNewNoteTemplateItems({
    workspaceRoot: filesystem.workingFolderPath.value,
    allWorkspaceFiles: allWorkspaceFiles.value
  })
)
const entryActions = useAppShellEntryActions()
const launchpad = useAppShellLaunchpad({
  storageKey: RECENT_WORKSPACES_STORAGE_KEY,
  workingFolderPath: filesystem.workingFolderPath,
  hasWorkspace: filesystem.hasWorkspace,
  allWorkspaceFiles,
  loadingAllFiles,
  readFileMetadata,
  readRecentWorkspaces,
  upsertRecentWorkspace,
  removeRecentWorkspace,
  readRecentNotes,
  writeRecentNotes,
  upsertRecentNote,
  removeRecentNote,
  renameRecentNote,
  normalizePathKey,
  toRelativePath,
  noteTitleFromPath,
  basenameLabel,
  formatRelativeTime,
  actionPort: entryActions.launchpadActionPort
})
const {
  recentViewedNotes,
  recentUpdatedNotes,
  launchpadRecentWorkspaces,
  launchpadShowWizardAction,
  resetWorkspaceRecentState,
  recordRecentWorkspace,
  removeRecentWorkspaceEntry,
  recordRecentNote,
  removeLaunchpadRecentNote,
  renameLaunchpadRecentNote,
  invalidateRecentNotes,
  dispose: disposeShellLaunchpad
} = launchpad
const favorites = useFavoritesController({
  workingFolderPath: filesystem.workingFolderPath,
  listFavorites,
  addFavorite,
  removeFavorite,
  renameFavorite
})
const indexingControllerShellPort = {
  workingFolderPath: filesystem.workingFolderPath,
  hasWorkspace: filesystem.hasWorkspace,
  indexingState: filesystem.indexingState,
  toRelativePath
}

const indexingControllerApiPort = {
  readIndexLogs,
  readIndexOverviewStats,
  requestIndexCancel,
  rebuildWorkspaceIndex,
  reindexMarkdownFileLexical,
  removeMarkdownFileFromIndex
}

const indexingControllerDocumentPort = {
  isMarkdownPath
}

const indexingControllerSurfacePort = {
  refreshBacklinks: (options?: RefreshBacklinksOptions) => shellOpenFlow?.refreshBacklinks(options) ?? Promise.resolve(),
}

const indexingControllerUiEffectsPort = {
  confirmStopCurrentOperation: () => typeof window === 'undefined' || window.confirm('Cancel current indexing run?'),
  notifyInfo: (message: string) => filesystem.notifyInfo(message),
  notifySuccess: (message: string) => filesystem.notifySuccess(message),
  notifyError: (message: string) => filesystem.notifyError(message)
}

const indexing = useAppIndexingController({
  indexingShellPort: indexingControllerShellPort,
  indexingApiPort: indexingControllerApiPort,
  indexingDocumentPort: indexingControllerDocumentPort,
  indexingSurfacePort: indexingControllerSurfacePort,
  indexingUiEffectsPort: indexingControllerUiEffectsPort
})
const {
  indexRunCurrentPath,
  indexStatusBusy,
  indexOverviewStats,
  indexLastRunFinishedAtMs,
  indexLastRunTitle,
  indexLastRunDurationMs,
  indexLogFilter,
  indexStatusModalVisible,
  indexStateLabel,
  indexStateClass,
  indexRunning,
  indexProgressLabel,
  indexActionLabel,
  indexStatusBadgeLabel,
  indexStatusBadgeClass,
  indexProgressPercent,
  indexProgressSummary,
  indexShowProgressBar,
  indexAlert,
  indexCurrentOperationLabel,
  indexCurrentOperationDetail,
  indexCurrentOperationPath,
  indexCurrentOperationStatusLabel,
  filteredIndexActivityRows,
  indexErrorCount,
  indexSlowCount,
  refreshIndexModalData,
  openIndexStatusModal: openIndexStatusModalInternal,
  closeIndexStatusModal: closeIndexStatusModalInternal,
  onIndexPrimaryAction: onIndexPrimaryActionInternal,
  enqueueMarkdownReindex,
  rebuildIndex: rebuildIndexInternal,
  runWorkspaceMutation,
  dispose: disposeIndexingController
} = indexing
const {
  readNoteSnapshot: readNoteSnapshotRaw,
  renameFileFromTitle,
  saveNoteBuffer: saveNoteBufferRaw
} = useAppNotePersistence({
  workingFolderPath: filesystem.workingFolderPath,
  virtualDocs,
  allWorkspaceFiles,
  ensureParentFolders,
  refreshActiveFileMetadata,
  upsertWorkspaceFilePath,
  loadAllFiles,
  enqueueMarkdownReindex,
  pathExists,
  renameEntry
})

const pagePasswordPrompt = usePagePasswordPrompt()

const indexNotesTotalCount = computed(() => indexOverviewStats.value?.workspace_notes_count ?? allWorkspaceFiles.value.length)
const indexNotesTotalLoading = computed(() => loadingAllFiles.value)
const indexProcessedNotesCount = computed(() => indexOverviewStats.value?.processed_notes_count ?? 0)
const indexLastRunFinishedAtLabel = computed(() => indexLastRunFinishedAtMs.value)
const indexLastRunTitleLabel = computed(() => indexLastRunTitle.value ?? '')
const indexLastRunDurationLabel = computed(() => indexLastRunDurationMs.value)
const workspaceMutationEffects = useWorkspaceMutationEffects({
  workingFolderPath: filesystem.workingFolderPath,
  allWorkspaceFiles,
  favoriteItems: favorites.items,
  filesystemErrorMessage: filesystem.errorMessage,
  getImmediatePathCandidates: () => multiPane.getOpenDocumentPaths(),
  applyImmediateLocalPathMoves: (moves, expandedMarkdownMoves) =>
    applyImmediatePathMovesLocally(
      {
        multiPane: {
          replacePath: (from, to) => multiPane.replacePath(from, to)
        },
        documentHistory: {
          replacePath: (from, to) => documentHistory.replacePath(from, to)
        },
        editorState: {
          movePath: (from, to) => editorState.movePath(from, to)
        },
        renameLaunchpadRecentNote: (from, to) => renameLaunchpadRecentNote(from, to),
        virtualDocs,
        backlinks
      },
      moves,
      expandedMarkdownMoves
    ),
  applyDeferredLocalPathMoves: (moves, expandedMarkdownMoves) =>
    applyDeferredPathMovesLocally(
      {
        multiPane: {
          replacePath: (from, to) => multiPane.replacePath(from, to)
        },
        documentHistory: {
          replacePath: (from, to) => documentHistory.replacePath(from, to)
        },
        editorState: {
          movePath: (from, to) => editorState.movePath(from, to)
        },
        renameLaunchpadRecentNote: (from, to) => renameLaunchpadRecentNote(from, to),
        virtualDocs,
        backlinks,
        replaceWorkspaceFilePath: (from, to) => replaceWorkspaceFilePath(from, to)
      },
      moves,
      expandedMarkdownMoves
    ),
  renameFavorite: (fromPath, toPath) => favorites.renameFavorite(fromPath, toPath),
  updateWikilinksForRename,
  updateWikilinksForPathMoves,
  moveNoteHistoryEntries,
  runWorkspaceMutation,
  listOpenNotes: () =>
    multiPane.getOpenDocumentPaths().map((path) => ({ path, dirty: editorState.getStatus(path).dirty })),
  saveOpenNote: (path) => editorRef.value?.saveOpenDocument(path) ?? Promise.resolve(false),
  pathExists,
  readTextFile,
  writeTextFile,
  moveEntry,
})
const modalController = useAppModalController({
  quickOpenVisible,
  themePickerVisible,
  settingsModalVisible,
  indexStatusModalVisible,
  newFileModalVisible,
  newFolderModalVisible,
  openDateModalVisible,
  spellcheckDictionaryModalVisible,
  shortcutsModalVisible,
  aboutModalVisible,
  workspaceSetupWizardVisible,
  focusEditor: () => {
    editorRef.value?.focusEditor()
  }
})
const {
  rememberFocusBeforeModalOpen,
  hasBlockingModalOpen,
  restoreFocusAfterModalClose,
  trapTabWithinActiveModal
} = modalController

function openSettings() {
  closeOverflowMenu()
  rememberFocusBeforeModalOpen()
  settingsModalVisible.value = true
  return true
}

function closeSettings() {
  settingsModalVisible.value = false
  void nextTick(() => restoreFocusAfterModalClose())
}
const constitutedContextActions = useAppShellConstitutedContextActions({
  activeFilePath,
  constitutedContext,
  filesystem: {
    hasWorkspace: filesystem.hasWorkspace,
    workingFolderPath: filesystem.workingFolderPath,
    errorMessage: filesystem.errorMessage,
    notifyError: (message) => filesystem.notifyError(message)
  },
  contextActionLoading,
  noteTitleFromPath,
})
const {
  removeLocalPathFromConstitutedContext,
  removePinnedPathFromConstitutedContext,
  toggleActiveNoteInConstitutedContext,
} = constitutedContextActions

const search = useAppShellSearch({
  workingFolderPath: filesystem.workingFolderPath,
  allWorkspaceFiles,
  ensureAllFilesLoaded: loadAllFiles,
  toRelativePath,
  ftsSearch,
  notifyError: (message: string) => filesystem.notifyError(message)
})
const {
  searchQuery,
  searchLoading,
  hasSearched,
  groupedSearchResults,
  globalSearchMode,
  resetSearchState,
  runGlobalSearch,
  selectGlobalSearchMode,
  dispose: disposeShellSearch
} = search
const searchModeOptions: Array<{ mode: SearchMode; label: string }> = [
  { mode: 'lexical', label: 'Lexical' }
]
/**
 * Frozen opening context for the palette browse suggestions: captured when
 * the palette opens so suggestions act on what the user saw (editor selection
 * before focus moves to the palette input, explorer selection, daily note).
 */
const paletteContextSnapshot = ref<PaletteContextSnapshot>({ ...EMPTY_PALETTE_CONTEXT })

watch(quickOpenVisible, (visible) => {
  if (!visible) return
  try {
    const activePath = activeFilePath.value
    const root = filesystem.workingFolderPath.value
    paletteContextSnapshot.value = {
      activeFilePath: activePath,
      editorSelectionText: editorRef.value?.getSelectionText() ?? '',
      editorSelectionMarkdown: editorRef.value?.getSelectionMarkdown() ?? '',
      explorerSelectionPath: explorerRef.value?.getSelectedFilePath() ?? null,
      isDailyNote: Boolean(root && activePath && activePath === workspaceDailyNotePath(root, formatIsoDate(new Date())))
    }
  } catch (error) {
    // The snapshot is a nicety: opening the palette must never depend on it.
    console.error('[palette] context snapshot capture failed', error)
  }
})

/**
 * Command usage habits for palette personalization: seeded from storage and
 * persisted on every recorded execution (recent and frequent commands shape
 * only the empty-query browse state).
 */
const quickOpenCommandUsage = ref<CommandUsage>(readPersistedCommandUsage(COMMAND_USAGE_STORAGE_KEY))
watch(quickOpenCommandUsage, (usage) => persistCommandUsage(COMMAND_USAGE_STORAGE_KEY, usage), { deep: true })

const paletteContextState = {
  explorerSelectionPath: computed(() => paletteContextSnapshot.value.explorerSelectionPath),
  editorSelectionText: computed(() => paletteContextSnapshot.value.editorSelectionText),
  editorSelectionMarkdown: computed(() => paletteContextSnapshot.value.editorSelectionMarkdown)
}

const { paletteActions } = useAppShellPaletteActions({
  statePort: {
    activeFilePath,
    quickOpenQuery,
    hasWorkspace: filesystem.hasWorkspace,
    spellcheckEnabled,
    editorRulerVisible,
    ...paletteContextState
  },
  documentPort: {
    isMarkdownPath
  },
  favoritesPort: {
    isFavorite: (path) => favorites.isFavorite(path)
  },
  themePort: {
    availableThemes
  },
  actionPort: entryActions.shellPaletteActionPort
})

const quickOpenDataPort = {
  allWorkspaceFiles,
  workingFolderPath: filesystem.workingFolderPath,
  recentViewedNotes
}

const quickOpenDocumentPort = {
  isIsoDate,
  toRelativePath,
  dailyNotePath: workspaceDailyNotePath
}

const quickOpenPalettePort = {
  paletteActions,
  paletteActionPriority: PALETTE_ACTION_PRIORITY
}

const {
  quickOpenIsActionMode,
  quickOpenActionGroups,
  quickOpenResults,
  paletteResults,
  paletteCategories: quickOpenPaletteCategories,
  quickOpenBrowseRecentResults,
  quickOpenBrowseFavoriteResults,
  quickOpenBrowseActionResults,
  quickOpenBrowseItems,
  quickOpenContextSuggestions,
  quickOpenHasTextQuery,
  quickOpenItemCount,
  quickOpenTabMenu,
  quickOpenTabMenuItems,
  openQuickOpenTabMenu,
  closeQuickOpenTabMenu,
  moveQuickOpenTabMenuSelection,
  setQuickOpenTabMenuItemIndex,
  recordQuickOpenCommandUsage,
  moveQuickOpenSelection,
  setQuickOpenActiveIndex,
  resetQuickOpenState
} = useAppQuickOpen({
  quickOpenDataPort,
  quickOpenDocumentPort,
  quickOpenPalettePort,
  quickOpenContentPort: { searchNoteContent: (query) => ftsSearch(query) },
  quickOpenContextPort: { snapshot: paletteContextSnapshot },
  commandUsage: quickOpenCommandUsage,
  quickOpenQuery,
  quickOpenActiveIndex
})

const shellModals = useAppShellModals({
  statePort: {
    quickOpenVisible,
    quickOpenQuery,
    quickOpenActiveIndex,
    quickOpenItemCount,
    newFileModalVisible,
    newFilePathInput,
    newFileModalError,
    newFileTemplatePath,
    newFolderModalVisible,
    newFolderPathInput,
    newFolderModalError,
    openDateModalVisible,
    openDateInput,
    openDateModalError,
    designSystemDebugVisible,
    shortcutsModalVisible,
    shortcutsFilterQuery,
    aboutModalVisible,
    workspaceSetupWizardVisible,
    workspaceSetupWizardBusy
  },
  actionPort: {
    rememberFocusBeforeModalOpen,
    restoreFocusAfterModalClose,
    closeOverflowMenu,
    resetQuickOpenState,
    ensureAllFilesLoaded: loadAllFiles,
    hasAllFilesLoaded: () => allWorkspaceFiles.value.length > 0,
    syncEditorZoom: () => shellPersistence.syncEditorZoom(),
    submitNewFileFromModal: () => {
      void workspaceEntries.submitNewFileFromModal()
    },
    submitNewFolderFromModal: () => {
      void workspaceEntries.submitNewFolderFromModal()
    },
    submitOpenDateFromModal: () => {
      void workspaceEntries.submitOpenDateFromModal()
    }
  },
  domPort: {
    focusQuickOpenInput: () => {
      document.querySelector<HTMLInputElement>('[data-quick-open-input="true"]')?.focus()
    },
    focusShortcutsFilterInput: () => {
      document.querySelector<HTMLInputElement>('[data-shortcuts-filter="true"]')?.focus()
    },
    focusOpenDateInput: () => {
      document.querySelector<HTMLInputElement>('[data-open-date-input="true"]')?.focus()
    },
    focusNewFileInput: () => {
      document.querySelector<HTMLInputElement>('[data-new-file-input="true"]')?.focus()
    },
    focusNewFolderInput: () => {
      document.querySelector<HTMLInputElement>('[data-new-folder-input="true"]')?.focus()
    },
    scrollQuickOpenActiveItemIntoView: () => {
      if (!quickOpenVisible.value) return
      void nextTick(() => {
        const modalList = document.querySelector<HTMLElement>('[data-modal="quick-open"] .modal-list')
        if (!modalList) return
        const activeItem = modalList.querySelector<HTMLElement>('.modal-item.active')
        activeItem?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'auto' })
      })
    }
  },
  currentIsoDate: () => formatIsoDate(new Date())
})
const {
  closeAboutModal,
  openShortcutsModal,
  closeShortcutsModal,
  openDesignSystemDebugModal,
  closeDesignSystemDebugModal,
  openWorkspaceSetupWizard,
  closeWorkspaceSetupWizard,
  openQuickOpen,
  closeQuickOpen,
  openNewFileModal,
  closeNewFileModal,
  openNewFolderModal,
  closeNewFolderModal,
  openOpenDateModal,
  closeOpenDateModal,
  openShortcutsFromOverflow,
  openAboutFromOverflow,
  openShortcutsFromPalette,
  onNewFileInputKeydown,
  onNewFolderInputKeydown,
  onOpenDateInputKeydown
} = shellModals
const workspaceEntries = useAppShellWorkspaceEntries({
  statePort: {
    workingFolderPath: filesystem.workingFolderPath,
    activeFilePath,
    newFilePathInput,
    newFileModalError,
    newFileTemplatePath,
    newFolderPathInput,
    newFolderModalError,
    openDateInput,
    openDateModalError
  },
  documentPort: {
    normalizeRelativeNotePath,
    hasForbiddenEntryNameChars,
    isReservedEntryName,
    parentPrefixForModal,
    parseIsoDateInput
  },
  fsPort: {
    listChildren,
    pathExists,
    createEntry,
    ensureParentFolders,
    readTextFile,
    writeTextFile,
    openTabWithAutosave: (path, options) => openTabWithAutosave(path, options),
    upsertWorkspaceFilePath,
    openDailyNote: (date) => openDailyNote(date, openTabWithAutosave)
  },
  modalPort: {
    openNewFileModal,
    closeNewFileModal,
    openNewFolderModal,
    closeNewFolderModal,
    openOpenDateModal,
    closeOpenDateModal
  }
})
const {
  createNewFileFromPalette,
  createNewFileFromActiveDirectory,
  openSpecificDateNote,
  onExplorerRequestCreate,
  submitNewFileFromModal,
  submitNewFolderFromModal,
  submitOpenDateFromModal
} = workspaceEntries

const mediaQuery = typeof window !== 'undefined'
  ? window.matchMedia('(prefers-color-scheme: dark)')
  : null

const navigationWorkspacePort = {
  hasWorkspace: filesystem.hasWorkspace,
  allWorkspaceFiles,
  setErrorMessage: (message: string) => {
    filesystem.errorMessage.value = message
  },
  toRelativePath,
  ensureAllFilesLoaded: loadAllFiles,
  recordRecentNote
}

const navigationEditorPort = {
  activeFilePath,
  saveActiveDocument: async () => {
    await editorRef.value?.saveNow()
  },
  focusEditor: () => {
    editorRef.value?.focusEditor()
  },
  getDocumentStatus: (path: string) => editorState.getStatus(path),
  isMarkdownPath,
  isTextFile: async (path: string) => await isTextFile(path)
}

const navigationPanePort = {
  getActiveTab: () => multiPane.getActiveTab(),
  getActiveDocumentPath: (paneId?: string) => multiPane.getActiveDocumentPath(paneId),
  getActivePaneId: () => multiPane.layout.value.activePaneId,
  getPaneOrder: () => multiPane.paneOrder.value,
  getDocumentPathsForPane: (paneId: string) => documentPathsForPane(multiPane.layout.value.panesById, paneId),
  openPathInPane: (path: string, paneId?: string) => multiPane.openPathInPane(path, paneId),
  openInspectorInPane: (path: string, paneId?: string) => multiPane.openInspectorInPane(path, paneId),
  revealDocumentInPane: (path: string, paneId?: string) => multiPane.revealDocumentInPane(path, paneId),
  setActivePathInPane: (paneId: string, path: string) => multiPane.setActivePathInPane(paneId, path),
  openSurfaceInPane: (type: 'home', paneId?: string) => multiPane.openSurfaceInPane(type, paneId),
  findPaneContainingSurface: (type: 'home') => multiPane.findPaneContainingSurface(type),
  getRecentTabTarget: (direction: 'next' | 'previous') => multiPane.getRecentTabTarget(direction),
  cycleRecentTab: (direction: 'next' | 'previous') => multiPane.cycleRecentTab(direction),
  reopenLastClosedTab: () => multiPane.reopenLastClosedTab()
}

const navigationHistoryPort = {
  documentHistory,
  home: {
    read: readHomeHistorySnapshot,
    current: () => buildHomeHistorySnapshot(),
    stateKey: homeSnapshotStateKey,
    label: homeHistoryLabel,
    open: async (_snapshot: HomeHistorySnapshot): Promise<boolean> => {
      multiPane.openSurfaceInPane('home')
      return true
    }
  }
}

const readingPositions = usePaneReadingPositions()
const navigation = useAppNavigationController({
  workspacePort: navigationWorkspacePort,
  editorPort: navigationEditorPort,
  panePort: navigationPanePort,
  historyPort: navigationHistoryPort,
  readingPositionPort: {
    capture: (paneId, path) => {
      readingPositions.capture(paneId, path, editorRef.value?.getPaneScrollTop(paneId) ?? 0)
    },
    restore: (paneId, path) => {
      void editorRef.value?.setPaneScrollTop(paneId, readingPositions.read(paneId, path))
    }
  }
})
const {
  isApplyingHistoryNavigation,
  historyTargetLabel,
  recordHomeHistorySnapshot,
  openTabWithAutosave,
  setActiveTabWithAutosave,
  openHistoryEntry,
  goBackInHistory,
  goForwardInHistory,
  cycleRecentTabWithAutosave,
  reopenLastClosedTab,
} = navigation
shellOpenFlow = useAppShellOpenFlow({
  workspacePort: {
    workingFolderPath: filesystem.workingFolderPath,
    sidebarVisible: workspace.sidebarVisible,
    setSidebarMode: (mode) => workspace.setSidebarMode(mode),
    errorMessage: filesystem.errorMessage
  },
  editorPort: {
    activeFilePath,
    editorState,
    editorRef,
    virtualDocs,
    explorerRef
  },
  contextPort: {
    resetForAnchor: (path: string) => constitutedContext.resetForAnchor(path)
  },
  dataPort: {
    refreshActiveFileMetadata,
    isMarkdownPath,
    loadWikilinkTargets,
    pathExists,
    readTextFile,
    dailyNotePath: workspaceDailyNotePath,
    isIsoDate,
    sanitizeRelativePath,
    resolveExistingWikilinkPath,
    extractHeadingsFromMarkdown
  },
  navigationPort: {
    openTabWithAutosave,
    openDailyNote: (date, openPath) => openDailyNote(date, openPath),
    resolveAdjacentPaneId: () => {
      const order = multiPane.paneOrder.value
      if (order.length < 2) return null
      const activeIndex = order.indexOf(multiPane.layout.value.activePaneId)
      if (activeIndex < 0) return null
      return order[(activeIndex + 1) % order.length]
    }
  },
  uiPort: {
    closeQuickOpen: () => closeQuickOpen()
  }
})
const {
  backlinks,
  backlinksLoading,
  backlinksError,
  openTodayNote,
  openYesterdayNote,
  showExplorerForActiveFile,
  openWikilinkTarget,
  createNoteFromPaletteTitle,
  loadWikilinkHeadings,
  openNoteAtTarget,
  openQuickResult,
  onSearchResultOpen,
  onBacklinkOpen,
  onExplorerOpen
} = shellOpenFlow

/**
 * Dispatches a unified palette result to its execution path: notes honor the
 * keyboard open target (active pane tab, new tab, adjacent pane), daily rows
 * reuse the quick-open flow, commands run through the action runner, passages
 * reveal the matched snippet, and the create action seeds a new note titled
 * with the query.
 */
function onQuickOpenSelectPaletteResult(result: PaletteResult, target: PaletteOpenTarget = 'active') {
  if (result.kind === 'note') {
    void openNoteAtTarget(result.path, target)
    return
  }
  if (result.kind === 'daily') {
    void openQuickResult({ kind: 'daily', date: result.date, path: result.path, label: result.date, exists: result.exists })
    return
  }
  if (result.kind === 'command') {
    runQuickOpenAction(result.actionId)
    return
  }
  if (result.kind === 'passage') {
    const match = result.matches[0]
    if (!match) return
    closeQuickOpen()
    void onSearchResultOpen({ path: result.path, snippet: match.snippet })
    return
  }
  if (result.kind === 'help') {
    const topicFilter = result.id === 'help-shortcuts'
      ? ''
      : ({
          'help-links': 'link',
          'help-backlinks': 'backlink',
          'help-daily-notes': 'daily',
          'help-search': 'search',
          'help-panes': 'pane'
        } as const)[result.id] ?? ''
    shortcutsFilterQuery.value = topicFilter
    void openShortcutsModal()
    return
  }
  if (result.kind === 'create') {
    void createNoteFromPaletteTitle(result.title)
  }
}

/** Copies the wikilink token for a note, resolved from the workspace root. */
function copyNoteLinkToken(path: string) {
  void writeClipboardText(noteLinkToken(filesystem.workingFolderPath.value, path))
}

/**
 * Runs a secondary action from a note result's Tab menu. Copy-link and the
 * favorite toggle keep the palette open for successive operations; opening
 * and reveal actions close it exactly like the primary Enter path.
 */
function onQuickOpenRunTabMenuAction(menu: QuickOpenTabMenu, action: PaletteTabActionId) {
  if (action === 'copy-link') {
    copyNoteLinkToken(menu.path)
    closeQuickOpenTabMenu()
    return
  }
  if (action === 'toggle-favorite') {
    if (favorites.isFavorite(menu.path)) void favorites.removeFavorite(menu.path)
    else void favorites.addFavorite(menu.path)
    closeQuickOpenTabMenu()
    return
  }
  if (action === 'open-new-tab') {
    void openNoteAtTarget(menu.path, 'new-tab')
    return
  }
  if (action === 'open-adjacent') {
    void openNoteAtTarget(menu.path, 'adjacent')
    return
  }
  void revealInFileManager(menu.path)
  closeQuickOpen()
}

const paneRuntime = useAppShellPaneRuntime({
  activeFilePath,
  multiPane,
  editorState,
  editorRef,
  workspace: {
    sidebarMode: workspace.sidebarMode,
    setSidebarMode: (mode) => workspace.setSidebarMode(mode),
    toggleSidebar: () => workspace.toggleSidebar()
  },
  search: {
    selectGlobalSearchMode: (mode) => selectGlobalSearchMode(mode)
  },
  setActiveTabWithAutosave,
  propertiesPreview,
  propertyParseErrorCount,
  copyNoteLink: (path: string) => {
    copyNoteLinkToken(path)
  },
  revealPathInExplorer: (path: string) => {
    void showExplorerForActiveFile({ focusTree: true, path })
  },
  lockNote: (path: string) => {
    if (path === activeFilePath.value) void onPageProtectionAction('lock')
    else void lockPath(path)
  },
  createNoteInPane: () => {
    void createNewFileFromActiveDirectory()
  }
})
const {
  onPaneTabClick,
  onPaneTabClose,
  onPaneTabCloseOthers,
  onPaneTabCloseLeft,
  onPaneTabCloseRight,
  onPaneTabCloseAll,
  onPaneTabCloseUnpinned,
  onPaneTabPin,
  onPaneTabReorder,
  onPaneTabDrop,
  onPaneTabMoveToOtherPane,
  onPaneTabCopyLink,
  onPaneTabRevealInExplorer,
  onPaneTabLock,
  onPaneCreateNote,
  closeActiveTab,
  onEditorStatus,
  onEditorOutline,
  onEditorProperties,
  setSidebarMode,
  onGlobalSearchModeSelect,
  saveActiveTab,
} = paneRuntime

/**
 * Routes a breadcrumb segment action to the shell ports.
 *
 * Neither reveal path opens the document, so the active document never changes.
 * `reveal-in-explorer` expands the tree to the segment; `reveal-in-file-manager`
 * hands the path to the OS, matching the explorer's own context menu entry.
 */
function onBreadcrumbAction(payload: { kind: 'folder' | 'document'; path: string; action: 'reveal-in-explorer' | 'reveal-in-file-manager' | 'copy-link' }) {
  if (payload.action === 'copy-link') {
    copyNoteLinkToken(payload.path)
    return
  }
  if (payload.action === 'reveal-in-file-manager') {
    void revealInFileManager(payload.path)
    return
  }
  void showExplorerForActiveFile({ focusTree: true, path: payload.path })
}

const activeProtection = ref({ isProtected: false, isLocked: false })
async function refreshActiveProtection(path: string) {
  if (!path || !isMarkdownPath(path)) {
    activeProtection.value = { isProtected: false, isLocked: false }
    return
  }
  try {
    const [status] = await pageProtectionStatus([path])
    if (activeFilePath.value === path && status) activeProtection.value = status
  } catch {
    if (activeFilePath.value === path) activeProtection.value = { isProtected: false, isLocked: true }
  }
}
watch(activeFilePath, (path) => {
  activeProtection.value = { isProtected: false, isLocked: Boolean(path) }
  void refreshActiveProtection(path)
}, { immediate: true, flush: 'sync' })
const onProtectionChanged = () => { void refreshActiveProtection(activeFilePath.value) }
onMounted(() => window.addEventListener('page-protection-changed', onProtectionChanged))
onBeforeUnmount(() => window.removeEventListener('page-protection-changed', onProtectionChanged))

const { run: onPageProtectionAction, lockPath } = usePageProtectionActions({
  currentPath: () => activeFilePath.value,
  canProtect: isMarkdownPath,
  isUnsaved: () => Boolean(activeStatus.value.dirty || activeStatus.value.saving || activeStatus.value.saveError),
  save: async () => { await saveActiveTab(); await nextTick() },
  reload: async () => { await editorRef.value?.reloadCurrent() },
  refresh: refreshActiveProtection,
  prompt: pagePasswordPrompt.request,
  reportError: (message) => { filesystem.errorMessage.value = message }
})

const shellViewModels = useAppShellViewModels({
  theme: {
    activeColorScheme,
    availableThemes
  },
  search: {
    shortcutsFilterQuery,
    themePickerQuery
  },
  workspace: {
    workingFolderPath: filesystem.workingFolderPath,
    activeFilePath,
    activeStatus,
    activeFileMetadata,
    virtualDocs,
    editorZoom,
    getActiveTab: () => multiPane.getActiveTab(),
    toRelativePath
  },
  history: {
    backTargets: documentHistory.backTargets,
    forwardTargets: documentHistory.forwardTargets
  },
  notes: {
    backlinks,
  },
  context: {
    constitutedContext
  },
  launchpad: {
    recentWorkspaces: launchpadRecentWorkspaces,
    recentViewedNotes,
    recentUpdatedNotes,
    showWizardAction: launchpadShowWizardAction
  },
  labels: {
    formatTimestamp: (value) => formatTimestamp(value ?? null)
  },
  isMacOs,
  libs: {
    buildShortcutSections,
    buildMetadataRows,
    buildSystemThemeLabel,
    buildThemePickerItems,
    basenameLabel
  },
  historyLabels: {
    historyTargetLabel: (entry) => historyTargetLabel(entry)
  }
})

const {
  systemThemeLabel,
  themePickerItems,
  filteredShortcutSections,
  metadataRows,
  backlinkCount,
  activeNoteInContext,
  localContextItems,
  pinnedContextItems,
  launchpadPaneViewModel,
  backShortcutLabel,
  forwardShortcutLabel,
  homeShortcutLabel,
  commandPaletteShortcutLabel,
  zoomPercentLabel,
  backHistoryItems,
  forwardHistoryItems
} = shellViewModels

const shellModalInteractions = useAppShellModalInteractions({
  quickOpenPort: {
    quickOpenVisible,
    quickOpenIsActionMode,
    quickOpenHasTextQuery,
    quickOpenActiveIndex,
    quickOpenActionGroups,
    quickOpenResults,
    quickOpenPaletteResults: paletteResults,
    quickOpenBrowseItems,
    paletteActions,
    moveQuickOpenSelection,
    openQuickResult,
    selectPaletteResult: onQuickOpenSelectPaletteResult,
    openQuickResultAtTarget: (path, target) => openNoteAtTarget(path, target),
    quickOpenTabMenu,
    quickOpenTabMenuItems,
    openQuickOpenTabMenu,
    closeQuickOpenTabMenu,
    moveQuickOpenTabMenuSelection,
    setQuickOpenTabMenuItemIndex,
    runQuickOpenTabMenuAction: onQuickOpenRunTabMenuAction,
    recordQuickOpenCommandUsage
  },
  themePickerPort: {
    themePickerVisible,
    themePickerQuery,
    themePickerActiveIndex,
    themePickerItems,
    themePickerHasPreview,
    themePreference
  },
  closeQuickOpen: (restoreFocus = true) => closeQuickOpen(restoreFocus),
  closeOverflowMenu: () => closeOverflowMenu(),
  rememberFocusBeforeModalOpen,
  restoreFocusAfterModalClose,
  focusEditor: () => editorRef.value?.focusEditor(),
  focusQuickOpenInput: () => {
    document.querySelector<HTMLInputElement>('[data-quick-open-input="true"]')?.focus()
  },
  focusThemePickerInput: () => {
    document.querySelector<HTMLInputElement>('[data-theme-picker-input="true"]')?.focus()
  },
  scrollThemePickerActiveItemIntoView: () => {
    if (!themePickerVisible.value) return
    void nextTick(() => {
      const modalList = document.querySelector<HTMLElement>('[data-modal="theme-picker"] .modal-list')
      if (!modalList) return
      const activeItem = modalList.querySelector<HTMLElement>('.modal-item.active')
      activeItem?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'auto' })
    })
  },
  setErrorMessage: (message: string) => {
    filesystem.errorMessage.value = message
  },
  canRestoreEditorFocusAfterAction: () =>
    !newFileModalVisible.value &&
    !newFolderModalVisible.value &&
    !openDateModalVisible.value &&
    !designSystemDebugVisible.value &&
    !shortcutsModalVisible.value &&
    !themePickerVisible.value &&
    !workspaceSetupWizardVisible.value,
  applyTheme,
  applyThemePreview
})

async function toggleActiveNoteSourceMode() {
  if (!activeFilePath.value || !isMarkdownPath(activeFilePath.value)) return
  await editorRef.value?.setActiveMarkdownSourceMode?.(!editorRef.value?.isActiveEditorSourceSurface?.())
}
const {
  runQuickOpenAction,
  onQuickOpenEnter,
  onQuickOpenInputKeydown,
  moveThemePickerSelection,
  closeThemePickerModal,
  previewThemePickerItem,
  selectThemeFromModal,
  onThemePickerEnter,
  onThemePickerInputKeydown,
  openThemePickerFromOverflow
} = shellModalInteractions
const historyUi = useAppShellHistoryUi({
  topbarPort: {
    getHistoryButtonEl: (side) => topbarRef.value?.getHistoryButtonEl(side) ?? null,
    containsOverflowTarget: (target) => topbarRef.value?.containsOverflowTarget(target) ?? false,
    containsHistoryMenuTarget: (side, target) => topbarRef.value?.containsHistoryMenuTarget(side, target) ?? false
  },
  closeOverflowMenu,
  canOpenMenu: (side) => side === 'back' ? documentHistory.canGoBack.value : documentHistory.canGoForward.value,
  getTargetCount: (side) => side === 'back'
    ? documentHistory.backTargets.value.length
    : documentHistory.forwardTargets.value.length,
  navigationPort: {
    goBackInHistory: async () => {
      await goBackInHistory()
    },
    goForwardInHistory: async () => {
      await goForwardInHistory()
    },
    openHistoryEntry,
    documentHistory: {
      currentIndex: documentHistory.currentIndex,
      jumpToEntry: (index: number) => documentHistory.jumpToEntry(index)
    },
    isApplyingHistoryNavigation
  }
})
const {
  historyMenuOpen,
  historyMenuStyle,
  closeHistoryMenu,
  onHistoryButtonPointerDown,
  cancelHistoryLongPress,
  onHistoryButtonContextMenu,
  onHistoryButtonClick,
  onHistoryTargetClick,
  onWindowResize,
  onGlobalPointerDown: onGlobalPointerDownInternal,
  dispose: disposeHistoryUi
} = historyUi
const chromeRuntime = useAppShellChromeRuntime({
  editorRef,
  editorZoom,
  overflowMenuOpen,
  closeHistoryMenu: () => closeHistoryMenu(),
  closeOverflowMenu: () => closeOverflowMenu(),
  openDesignSystemDebugModal: () => openDesignSystemDebugModal(),
  showDebugTools,
  syncEditorZoom: (getZoom) => shellPersistence.syncEditorZoom(getZoom)
})
const {
  leftPaneWidth,
  rightPaneWidth,
  beginResize,
  onPointerMove,
  stopResize,
  toggleOverflowMenu,
  openDesignSystemDebugFromOverflow,
  zoomInFromOverflow,
  zoomOutFromOverflow,
  resetZoomFromOverflow,
  zoomInFromPalette,
  zoomOutFromPalette,
  resetZoomFromPalette
} = chromeRuntime
const commands = useAppShellCommands({
  workspacePort: {
    hasWorkspace: filesystem.hasWorkspace,
    activeFilePath,
    allWorkspaceFiles,
    setSidebarMode: (mode) => workspace.setSidebarMode(mode),
    notifyError: (message) => filesystem.notifyError(message),
    notifySuccess: (message) => filesystem.notifySuccess(message)
  },
  documentPort: {
    isMarkdownPath,
    normalizePathKey,
    toRelativePath,
    clearEditorStatusForPaths: (paths: string[]) =>
      clearEditorStatusForPathsInPane(paths, (path) => editorState.clearStatus(path)),
    resetActiveOutline: () => editorState.setActiveOutline([]),
    isDirty: (path) => editorState.getStatus(path).dirty,
    saveOpenDocument: async (path) => await (editorRef.value?.saveOpenDocument(path) ?? Promise.resolve(false))
  },
  panePort: {
    activePaneId: computed(() => multiPane.layout.value.activePaneId),
    panesById: computed(() => multiPane.layout.value.panesById),
    openSurfaceInPane: (type) => multiPane.openSurfaceInPane(type),
    splitPane: (paneId, axis) => multiPane.splitPane(paneId, axis),
    setActivePane: (paneId) => multiPane.setActivePane(paneId),
    focusPaneByIndex: (index) => multiPane.focusPaneByIndex(index),
    focusAdjacentPane: (direction) => multiPane.focusAdjacentPane(direction),
    moveActiveTabToAdjacentPane: (direction) => multiPane.moveActiveTabToAdjacentPane(direction),
    closePane: (paneId) => multiPane.closePane(paneId),
    openDocumentInPane: (path, paneId) => multiPane.openDocumentInPane(path, paneId),
    joinAllPanes: () => multiPane.joinAllPanes(),
    resetToSinglePane: () => multiPane.resetToSinglePane(),
    closeAllTabsAndResetLayout: () => multiPane.closeAllTabsAndResetLayout(),
    closeAllTabsInPane: (paneId) => multiPane.closeAllTabsInPane(paneId),
    closeOtherTabsInPane: (paneId, tabId) => multiPane.closeOtherTabsInPane(paneId, tabId),
    reopenLastClosedTab: () => multiPane.reopenLastClosedTab()
  },
  navigationPort: {
    openTabWithAutosave,
    recordHomeHistorySnapshot,
  },
  favoritesPort: {
    isFavorite: (path) => favorites.isFavorite(path),
    addFavorite: (path) => favorites.addFavorite(path),
    removeFavorite: (path) => favorites.removeFavorite(path)
  },
  actionPort: {
    loadAllFiles,
    openQuickOpen,
    openTodayNote,
    openWorkspacePicker: () => onSelectWorkingFolder(),
    closeWorkspace: () => closeWorkspace(),
    revealInFileManager,
    convertMarkdownToWord: async (path: string) => await convertMarkdownToDocx(path),
    closeOverflowMenu,
    focusSearchInput: () => {
      document.querySelector<HTMLInputElement>('[data-search-input="true"]')?.focus()
    },
  }
})
const {
  openHomeViewFromPalette,
  openFavoritesPanelFromPalette,
  addActiveNoteToFavoritesFromPalette,
  removeActiveNoteFromFavoritesFromPalette,
  removeFavoriteFromList,
  toggleActiveNoteFavoriteFromRightPane,
  openSearchPanel,
  openFavoriteFromSidebar,
  revealActiveInExplorer,
  convertMarkdownToWord,
  openCommandPalette,
  closeAllTabsFromPalette,
  closeAllTabsOnCurrentPaneFromPalette,
  openWorkspaceFromPalette,
  closeWorkspaceFromPalette,
  closeOtherTabsFromPalette,
  reopenLastClosedTabFromPalette,
  splitPaneFromPalette,
  focusPaneFromPalette,
  focusNextPaneFromPalette,
  moveTabToNextPaneFromPalette,
  closeActivePaneFromPalette,
  joinPanesFromPalette,
  resetPaneLayoutFromPalette
} = commands

/**
 * Closes one pane from its own tab strip.
 *
 * The strip carries a pane id while the save-then-close flow targets the active
 * pane: focus the pane first, then reuse the palette flow so dirty documents
 * are saved before the pane is dropped.
 */
async function onPaneCloseFromTabStrip(payload: { paneId: string }) {
  multiPane.setActivePane(payload.paneId)
  await closeActivePaneFromPalette()
}

entryActions.bindLaunchpadActionPort({
  openQuickOpen: (initialQuery = '') => openQuickOpen(initialQuery),
  openCommandPalette: () => openCommandPalette(),
  openTodayNote: () => openTodayNote(),
})
entryActions.bindShellPaletteActionPort({
  openSettings,
  openIntegratedTerminal,
  openHomeViewFromPalette,
  openFavoritesPanelFromPalette,
  addActiveNoteToFavoritesFromPalette,
  removeActiveNoteFromFavoritesFromPalette,
  openSpellcheckDictionaryFromPalette: () => rootWorkflow.openSpellcheckDictionaryFromPalette(),
  openWorkspaceFromPalette,
  closeWorkspaceFromPalette,
  openShortcutsFromPalette,
  zoomInFromPalette,
  zoomOutFromPalette,
  resetZoomFromPalette,
  toggleSpellcheckFromPalette: () => rootWorkflow.toggleSpellcheckFromPalette(),
  toggleEditorRulerFromPalette: () => toggleEditorRulerVisible(),
  openTodayNote,
  openYesterdayNote,
  openSpecificDateNote,
  createNewFileFromPalette,
  convertMarkdownToWord,
  closeAllTabsFromPalette,
  closeAllTabsOnCurrentPaneFromPalette,
  closeOtherTabsFromPalette,
  reopenLastClosedTabFromPalette,
  splitPaneFromPalette,
  focusPaneFromPalette,
  focusNextPaneFromPalette,
  moveTabToNextPaneFromPalette,
  closeActivePaneFromPalette,
  joinPanesFromPalette,
  resetPaneLayoutFromPalette,
  revealActiveInExplorer,
  openExplorerSelection: (path: string) => {
    void openNoteAtTarget(path, 'active')
    return true
  },
  copyExplorerSelectionLink: (path: string) => {
    copyNoteLinkToken(path)
    return true
  },
  addExplorerSelectionToFavorites: (path: string) => {
    void favorites.addFavorite(path)
    return true
  },
  removeExplorerSelectionFromFavorites: (path: string) => {
    void favorites.removeFavorite(path)
    return true
  },
  revealExplorerSelection: (path: string) => {
    void revealInFileManager(path)
    return true
  },
  extractSelectionToLinkedNote: () => {
    void editorRef.value?.extractSelectionToLinkedNote()
    return true
  },
  copySelectionAsMarkdown: (markdown: string) => {
    void writeClipboardText(markdown || paletteContextSnapshot.value.editorSelectionText)
    return true
  },
  transformSelectionToHeading: () => Boolean(editorRef.value?.transformSelectionToHeading()),
  transformSelectionToList: () => Boolean(editorRef.value?.transformSelectionToList())
})
entryActions.bindThemeActionPort({
  openThemePickerFromPalette: () => shellModalInteractions?.openThemePickerFromPalette() ?? false,
  setThemeFromPalette: (next) => shellModalInteractions?.setThemeFromPalette(next) ?? false
})

const workspaceLifecycle = useAppShellWorkspaceLifecycle({
  shellPort: {
    storageKey: WORKING_FOLDER_STORAGE_KEY,
    workingFolderPath: filesystem.workingFolderPath,
    hasWorkspace: filesystem.hasWorkspace,
    activeFilePath,
    normalizePath,
    clearError: () => {
      filesystem.errorMessage.value = ''
    },
    notifyError: (message) => filesystem.notifyError(message)
  },
  controllerPort: {
    loadWorkingFolderInternal,
    closeWorkspaceInternal,
    resetWorkspaceState,
    applyWorkspaceFsChanges,
    relayEditorFsChanges: async (changes: WorkspaceFsChange[]) => {
      await editorRef.value?.applyWorkspaceFsChanges?.(changes)
    }
  },
  uiPort: {
    activePaneId: computed(() => multiPane.layout.value.activePaneId),
    resetToSinglePane: () => multiPane.resetToSinglePane(),
    closeAllTabsInPane: (paneId) => multiPane.closeAllTabsInPane(paneId),
    resetDocumentHistory: () => documentHistory.reset(),
    resetActiveOutline: () => editorState.setActiveOutline([]),
    resetSearchState,
    resetWorkspaceRecentState,
    recordRecentWorkspace,
    removeRecentWorkspaceEntry,
    invalidateRecentNotes,
    removeLaunchpadRecentNote,
    renameLaunchpadRecentNote,
    resetInspectorPanels: () => {
      backlinks.value = []
      backlinksLoading.value = false
      virtualDocs.value = {}
    },
    closeOverflowMenu
  },
  favoritesPort: {
    loadFavorites: () => favorites.loadFavorites(),
    reset: () => favorites.reset(),
    applyWorkspaceFsChanges: (changes) => favorites.applyWorkspaceFsChanges(changes),
    renameFavorite: (fromPath, toPath) => favorites.renameFavorite(fromPath, toPath)
  },
  fsPort: {
    selectWorkingFolder
  }
})
const {
  closeWorkspace,
  loadWorkingFolder,
  onSelectWorkingFolder,
  openRecentWorkspace
} = workspaceLifecycle
const appShellRuntimeLifecycle = useAppShellRuntimeLifecycle({
  persistencePort: {
    initializeShellPersistence: () => shellPersistence.initializeShellPersistence()
  },
  spellcheckPort: {
    loadSpellcheckPreference
  },
  workspaceLifecyclePort: {
    start: () => workspaceLifecycle.start(),
    dispose: () => workspaceLifecycle.dispose()
  },
  windowPort: {
    onGlobalPointerDown: (event) => rootWorkflow.onGlobalPointerDown(event),
    onWindowResize,
    onPointerMove,
    stopResize
  },
  themePort: {
    mediaQuery,
    onSystemThemeChanged
  }
})
const rootWorkflow = useAppShellRootWorkflow({
  runtimeLifecycle: appShellRuntimeLifecycle,
  indexing: {
    indexRunning,
    indexStatusModalVisible,
    refreshIndexModalData,
    openIndexStatusModal: openIndexStatusModalInternal,
    closeIndexStatusModal: closeIndexStatusModalInternal,
    onIndexPrimaryAction: onIndexPrimaryActionInternal,
    rebuildIndex: rebuildIndexInternal
  },
  modal: {
    rememberFocusBeforeModalOpen,
    restoreFocusAfterModalClose,
    spellcheckDictionaryModalVisible,
    toggleSpellcheckEnabled
  },
  surface: {
    overflowMenuOpen,
    closeOverflowMenu,
    onGlobalPointerDownInternal,
    openPathExternal,
    convertMarkdownToWord: async (path: string) => await convertMarkdownToDocx(path)
  },
  filesystem: {
    errorMessage: filesystem.errorMessage,
    selectedCount: filesystem.selectedCount,
    notifyError: (message) => filesystem.notifyError(message),
    notifySuccess: (message) => filesystem.notifySuccess(message),
    notifyInfo: (message) => filesystem.notifyInfo(message),
    hasWorkspace: filesystem.hasWorkspace
  },
  explorer: {
    favorites: {
      markFavoriteMissing: (path) => favorites.markFavoriteMissing(path)
    },
    removeLaunchpadRecentNote
  },
  editor: {
    editorRef
  },
  workspaceMutation: {
    handlePathRenamed: (payload) => workspaceMutationEffects.handlePathRenamed(payload),
    handlePathsMoved: (moves) => workspaceMutationEffects.handlePathsMoved(moves),
    undoLastMutation: () => workspaceMutationEffects.undoLastMutation(),
    canUndo: workspaceMutationEffects.canUndo
  },
  reloadAllFiles: loadAllFiles,
  disposers: [
    disposeShellLaunchpad,
    disposeIndexingController,
    disposeShellSearch,
    disposeHistoryUi
  ]
})
const {
  openIndexStatusModal,
  closeIndexStatusModal,
  closeSpellcheckDictionaryModal,
  onIndexPrimaryAction,
  rebuildIndexFromOverflow,
  onExplorerError,
  onExplorerSelection,
  onExplorerPathsDeleted,
  onExplorerConvertToWord,
  openPathNatively,
  onEditorPathRenamed,
  onExplorerPathRenamed,
  onExplorerPathsMoved,
  undoLastWorkspaceMutation,
  openActiveNoteHistory,
  onOutlineHeadingClick,
} = rootWorkflow
const workspaceSetup = useAppShellWorkspaceSetup({
  statePort: {
    workingFolderPath: filesystem.workingFolderPath,
    hasWorkspace: filesystem.hasWorkspace,
    busy: workspaceSetupWizardBusy
  },
  workspacePort: {
    selectWorkingFolder,
    loadWorkingFolder,
    loadAllFiles,
    invalidateRecentNotes
  },
  fsPort: {
    pathExists,
    createEntry,
    ensureParentFolders,
    enqueueMarkdownReindex
  },
  uiPort: {
    notifySuccess: (message) => filesystem.notifySuccess(message),
    notifyError: (message) => filesystem.notifyError(message),
    closeWorkspaceSetupWizard,
    upsertWorkspaceFilePath
  },
  pathPort: {
    sanitizeRelativePath
  }
})
const { applyWorkspaceSetupWizard } = workspaceSetup
const workspaceRouting = useAppShellWorkspaceRouting({
  lifecyclePort: {
    openWorkspacePicker: () => onSelectWorkingFolder(),
    openRecentWorkspace: (path) => openRecentWorkspace(path)
  },
  modalPort: {
    openWorkspaceSetupWizard: () => openWorkspaceSetupWizard(),
    closeWorkspaceSetupWizard: () => closeWorkspaceSetupWizard()
  },
  setupPort: {
    applyWorkspaceSetupWizard: (payload) => applyWorkspaceSetupWizard(payload)
  }
})
useAppShellKeyboard({
  isMacOs,
  statePort: {
    quickOpenVisible,
    terminalVisible,
    quickOpenIsActionMode,
    themePickerVisible,
    settingsModalVisible,
    historyMenuOpen,
    overflowMenuOpen,
    newFileModalVisible,
    newFolderModalVisible,
    openDateModalVisible,
    designSystemDebugVisible,
    aboutModalVisible,
    shortcutsModalVisible,
    workspaceSetupWizardVisible,
    indexStatusModalVisible,
  },
  guardsPort: {
    hasBlockingModalOpen,
    trapTabWithinActiveModal,
    shouldBlockGlobalShortcutsFromTarget,
    hasActiveTextSelectionInEditor
  },
  actionsPort: {
    closeNewFileModal,
    closeNewFolderModal,
    closeOpenDateModal,
    closeDesignSystemDebugModal,
    closeAboutModal,
    closeShortcutsModal,
    closeWorkspaceSetupWizard,
    closeIndexStatusModal,
    closeThemePickerModal,
    closeSettings,
    moveQuickOpenSelection,
    onQuickOpenEnter,
    moveThemePickerSelection,
    onThemePickerEnter,
    closeHistoryMenu,
    closeOverflowMenu,
    closeQuickOpen,
    closeIntegratedTerminal,
    goBackInHistory,
    goForwardInHistory,
    closeActiveTab,
    createNewFileFromActiveDirectory,
    openQuickOpen,
    openCommandPalette,
    openUniversalPalette: () => openQuickOpen(''),
    openSettings,
    openIntegratedTerminal,
    openTodayNote,
    openHomeView: openHomeViewFromPalette,
    splitPane: splitPaneFromPalette,
    focusPane: focusPaneFromPalette,
    moveActiveTabToAdjacentPane: (direction) => multiPane.moveActiveTabToAdjacentPane(direction),
    cycleRecentTab: cycleRecentTabWithAutosave,
    reopenLastClosedTab,
    // Cmd+Shift+F switches from local find to global search and carries the
    // query typed so far; an empty or missing local query keeps the global one.
    openSearchPanel: () => {
      const localQuery = editorRef.value?.takeFindQuery()
      if (localQuery && localQuery.trim()) searchQuery.value = localQuery
      openSearchPanel()
    },
    showExplorerForActiveFile,
    toggleSidebar: () => workspace.toggleSidebar(),
    toggleRightPane: () => workspace.toggleRightPane(),
    saveActiveTab
  }
})

</script>

<template>
  <div class="ide-root" :class="{ 'macos-overlay': isMacOs }">
    <PagePasswordDialog
      :key="pagePasswordPrompt.active.value?.id ?? 0"
      :visible="Boolean(pagePasswordPrompt.active.value)"
      :title="pagePasswordPrompt.active.value?.title ?? ''"
      :error="pagePasswordPrompt.error.value"
      :pending="pagePasswordPrompt.pending.value"
      :confirm="pagePasswordPrompt.active.value?.confirm ?? false"
      @submit="pagePasswordPrompt.submit"
      @cancel="pagePasswordPrompt.cancel"
    />
    <AppShellChromeSurface
      ref="topbarRef"
      :can-go-back="documentHistory.canGoBack.value"
      :can-go-forward="documentHistory.canGoForward.value"
      :back-shortcut-label="backShortcutLabel"
      :forward-shortcut-label="forwardShortcutLabel"
      :home-shortcut-label="homeShortcutLabel"
      :command-palette-shortcut-label="commandPaletteShortcutLabel"
      :has-workspace="filesystem.hasWorkspace.value"
      :sidebar-visible="workspace.sidebarVisible.value"
      :right-pane-visible="workspace.rightPaneVisible.value"
      :history-menu-open="historyMenuOpen"
      :history-menu-style="historyMenuStyle"
      :back-items="backHistoryItems"
      :forward-items="forwardHistoryItems"
      :pane-count="paneCount"
      :overflow-menu-open="overflowMenuOpen"
      :indexing-state="filesystem.indexingState.value"
      :zoom-percent-label="zoomPercentLabel"
      :active-theme-label="themePreference === 'system' ? systemThemeLabel : activeTheme.label"
      :show-debug-tools="showDebugTools"
      @history-button-click="onHistoryButtonClick"
      @history-button-context-menu="onHistoryButtonContextMenu"
      @history-button-pointer-down="onHistoryButtonPointerDown"
      @history-long-press-cancel="cancelHistoryLongPress"
      @history-target-click="onHistoryTargetClick"
      @open-today="void openHomeViewFromPalette()"
      @split-right="splitPaneFromPalette('row')"
      @split-down="splitPaneFromPalette('column')"
      @focus-pane="focusPaneFromPalette($event)"
      @focus-next="focusNextPaneFromPalette()"
      @move-tab-next="moveTabToNextPaneFromPalette()"
      @close-pane="closeActivePaneFromPalette()"
      @join-panes="joinPanesFromPalette()"
      @reset-layout="resetPaneLayoutFromPalette()"
      @toggle-sidebar="workspace.toggleSidebar()"
      @toggle-right-pane="workspace.toggleRightPane()"
      @toggle-overflow="toggleOverflowMenu"
      @open-command-palette="openCommandPalette"
      @open-shortcuts="openShortcutsFromOverflow"
      @open-about="openAboutFromOverflow"
      @open-design-system-debug="openDesignSystemDebugFromOverflow"
      @rebuild-index="void rebuildIndexFromOverflow()"
      @close-workspace="closeWorkspace"
      @zoom-in="zoomInFromOverflow"
      @zoom-out="zoomOutFromOverflow"
      @reset-zoom="resetZoomFromOverflow"
      @open-theme-picker="openThemePickerFromOverflow"
    />

    <main class="workspace-stack">
    <AppShellWorkspaceSurface
      ref="explorerRef"
      :sidebar-visible="workspace.sidebarVisible.value"
      :sidebar-mode="workspace.sidebarMode.value"
      :working-folder-path="filesystem.workingFolderPath.value"
      :has-workspace="filesystem.hasWorkspace.value"
      :left-pane-width="leftPaneWidth"
      :right-pane-visible="workspace.rightPaneVisible.value"
      :right-pane-width="rightPaneWidth"
      :active-file-path="activeFilePath"
      :active-note-title="activeNoteTitle"
      :active-state-label="activeStateLabel"
      :active-note-source-toggle-label="activeProtection.isLocked ? '' : activeNoteSourceToggleLabel"
      :page-protected="activeProtection.isProtected"
      :page-locked="activeProtection.isLocked"
      :can-protect-page="Boolean(activeFilePath && isMarkdownPath(activeFilePath))"
      :backlink-count="backlinkCount"
      :active-note-in-context="activeNoteInContext"
      :favorite-items="favorites.items.value"
      :favorites-loading="favorites.loading.value"
      :search-query="searchQuery"
      :global-search-mode="globalSearchMode"
      :search-mode-options="searchModeOptions"
      :has-searched="hasSearched"
      :search-loading="searchLoading"
      :grouped-search-results="groupedSearchResults"
      :to-relative-path="toRelativePath"
      :parse-search-snippet="parseSearchSnippet"
      :can-toggle-favorite="Boolean(activeFilePath)"
      :is-favorite="Boolean(activeFilePath && favorites.isFavorite(activeFilePath))"
      :indexing-state="filesystem.indexingState.value"
      :local-context-items="localContextItems"
      :pinned-context-items="pinnedContextItems"
      :can-reason-on-context="!constitutedContext.isEmpty.value"
      :is-launching-context-action="contextActionLoading"
      :outline="activeProtection.isLocked ? [] : editorState.activeOutline.value"
      :backlinks="backlinks"
      :backlinks-loading="backlinksLoading"
      :backlinks-error="backlinksError"
      :metadata-rows="metadataRows"
      :properties-preview="activeProtection.isLocked ? [] : propertiesPreview"
      :property-parse-error-count="activeProtection.isLocked ? 0 : propertyParseErrorCount"
      :can-undo="workspaceMutationEffects.canUndo.value"
      :known-file-paths="allWorkspaceFiles"
      @set-sidebar-mode="setSidebarMode"
      @explorer-open="onExplorerOpen"
      @explorer-path-renamed="onExplorerPathRenamed"
      @explorer-paths-moved="onExplorerPathsMoved"
      @explorer-paths-deleted="onExplorerPathsDeleted"
      @explorer-request-create="onExplorerRequestCreate"
      @explorer-selection="onExplorerSelection"
      @explorer-error="onExplorerError"
      @explorer-convert-to-word="onExplorerConvertToWord"
      @explorer-undo="undoLastWorkspaceMutation"
      @favorites-open="openFavoriteFromSidebar"
      @favorites-remove="removeFavoriteFromList"
      @select-working-folder="void workspaceRouting.openWorkspacePicker()"
      @update-search-query="searchQuery = $event"
      @run-global-search="runGlobalSearch"
      @select-global-search-mode="onGlobalSearchModeSelect"
      @open-search-result="onSearchResultOpen"
      @resize-start="beginResize"
      @toggle-favorite="void toggleActiveNoteFavoriteFromRightPane()"
      @active-note-toggle-source-mode="void toggleActiveNoteSourceMode()"
      @active-note-add-to-context="toggleActiveNoteInConstitutedContext()"
      @active-note-remove-from-context="toggleActiveNoteInConstitutedContext()"
      @outline-click="void onOutlineHeadingClick($event)"
      @backlink-open="void onBacklinkOpen($event)"
      @context-open="void onBacklinkOpen($event)"
      @context-remove-local="removeLocalPathFromConstitutedContext($event)"
      @context-remove-pinned="removePinnedPathFromConstitutedContext($event)"
      @context-pin="constitutedContext.pin()"
      @context-clear-local="constitutedContext.clearLocal()"
      @context-clear-pinned="constitutedContext.clearPinned()"
      @active-note-open-history="void openActiveNoteHistory()"
      @page-protection-action="void onPageProtectionAction($event)"
    >
      <template #center>
        <EditorPaneGrid
          ref="editorRef"
          :layout="multiPane.layout.value"
          :active-document-path="activeFilePath"
          :workspace-path="filesystem.workingFolderPath.value"
          :all-workspace-files="allWorkspaceFiles"
          :open-file="readTextFile"
          :open-externally="openPathNatively"
          :save-file="async (path, text) => { await writeTextFile(path, text); return { persisted: true } }"
          :spellcheck-enabled="spellcheckEnabled"
          :ruler-visible="editorRulerVisible"
          :cursor-style="editorPreferences.cursorStyle"
          :cursor-blink="editorPreferences.cursorBlink"
          :get-status="editorState.getStatus"
          :readNoteSnapshot="readNoteSnapshotRaw"
          :saveNoteBuffer="saveNoteBufferRaw"
          :renameFileFromTitle="renameFileFromTitle"
          :loadLinkTargets="loadWikilinkTargets"
          :loadLinkHeadings="loadWikilinkHeadings"
          :loadPropertyTypeSchema="loadPropertyTypeSchema"
          :savePropertyTypeSchema="savePropertyTypeSchema"
          :openLinkTarget="openWikilinkTarget"
          :launchpad="launchpadPaneViewModel"
          @pane-focus="multiPane.setActivePane($event.paneId)"
          @pane-tab-click="void onPaneTabClick($event)"
          @pane-tab-close="onPaneTabClose($event)"
          @pane-tab-close-others="onPaneTabCloseOthers($event)"
          @pane-tab-close-left="onPaneTabCloseLeft($event)"
          @pane-tab-close-right="onPaneTabCloseRight($event)"
          @pane-tab-close-all="onPaneTabCloseAll($event)"
          @pane-tab-close-unpinned="onPaneTabCloseUnpinned($event)"
          @pane-close="void onPaneCloseFromTabStrip($event)"
          @pane-tab-pin="onPaneTabPin($event)"
          @pane-tab-reorder="onPaneTabReorder($event)"
          @pane-tab-drop="onPaneTabDrop($event)"
          @pane-tab-move-to-other-pane="onPaneTabMoveToOtherPane($event)"
          @pane-tab-copy-link="onPaneTabCopyLink($event)"
          @pane-tab-reveal-in-explorer="onPaneTabRevealInExplorer($event)"
          @pane-tab-lock="onPaneTabLock($event)"
          @pane-create-note="onPaneCreateNote($event)"
          @pane-request-move-tab="multiPane.moveActiveTabToAdjacentPane($event.direction)"
          @external-reload="filesystem.notifyInfo(`Reloaded ${basenameLabel($event.path)} from disk.`)"
          @breadcrumb-action="onBreadcrumbAction($event)"
          @status="onEditorStatus"
          @path-renamed="onEditorPathRenamed"
          @outline="onEditorOutline"
          @properties="onEditorProperties"
          @signal-summary="onEditorSignalSummary($event)"
          @launchpad-open-workspace="void workspaceRouting.openWorkspacePicker()"
          @launchpad-open-wizard="void workspaceRouting.openWorkspaceSetupWizard()"
          @launchpad-open-command-palette="void launchpad.openCommandPaletteFromLaunchpad()"
          @launchpad-open-shortcuts="openShortcutsModal"
          @launchpad-open-recent-workspace="void workspaceRouting.openRecentWorkspace($event)"
          @launchpad-open-today="void openTodayNote()"
          @launchpad-open-quick-open="void launchpad.openQuickOpenFromLaunchpad()"
          @launchpad-create-note="void createNewFileFromPalette()"
          @launchpad-open-recent-note="void onExplorerOpen($event)"
          @launchpad-quick-start="void launchpad.launchQuickStart($event)"
        />
      </template>
      <template #terminal>
        <IntegratedTerminalPanel
          ref="terminalPanel"
          :visible="terminalVisible"
          :workspace-path="filesystem.workingFolderPath.value"
          :current-file-path="activeFilePath"
          :color-scheme="activeColorScheme"
          :preferences="terminalPreferences"
          @close="closeIntegratedTerminal"
        />
      </template>
    </AppShellWorkspaceSurface>
    </main>

    <WorkspaceStatusBar
      :active-file-label="activeFilePath ? basenameLabel(activeFilePath) : 'No file'"
      :active-state-label="activeStatus.saving ? 'saving...' : virtualDocs[activeFilePath] ? 'unsaved' : activeStatus.dirty ? 'edit' : 'saved'"
      :index-state-label="indexStateLabel"
      :index-state-class="indexStateClass"
      :signal-summary="activeEditorSignalSummary"
      :spellcheck-enabled="spellcheckEnabled"
      :save-error="activeStatus.saveError"
      @open-index-status="openIndexStatusModal"
      @navigate-signal="navigateActiveEditorSignal($event.kind, $event.direction)"
      @toggle-spellcheck="toggleSpellcheckEnabled"
    />

    <AppShellOverlays
      :toast-message="filesystem.notificationMessage.value"
      :toast-tone="filesystem.notificationTone.value"
      :to-relative-path="toRelativePath"
      :index-status-modal-visible="indexStatusModalVisible"
      :index-running="indexRunning"
      :index-status-busy="indexStatusBusy"
      :index-status-badge-label="indexStatusBadgeLabel"
      :index-status-badge-class="indexStatusBadgeClass"
      :index-show-progress-bar="indexShowProgressBar"
      :index-progress-percent="indexProgressPercent"
      :index-progress-label="indexProgressLabel"
      :index-progress-summary="indexProgressSummary"
      :index-run-current-path="indexRunCurrentPath"
      :index-current-operation-label="indexCurrentOperationLabel"
      :index-current-operation-detail="indexCurrentOperationDetail"
      :index-current-operation-path="indexCurrentOperationPath"
      :index-current-operation-status-label="indexCurrentOperationStatusLabel"
      :index-alert="indexAlert"
      :index-processed-notes-count="indexProcessedNotesCount"
      :index-notes-total-count="indexNotesTotalCount"
      :index-notes-total-loading="indexNotesTotalLoading"
      :last-run-finished-at-ms="indexLastRunFinishedAtLabel"
      :last-run-title="indexLastRunTitleLabel"
      :last-run-duration-ms="indexLastRunDurationLabel"
      :index-log-filter="indexLogFilter"
      :filtered-index-activity-rows="filteredIndexActivityRows"
      :index-error-count="indexErrorCount"
      :index-slow-count="indexSlowCount"
      :index-action-label="indexActionLabel"
      :format-duration-ms="formatDurationMs"
      :format-timestamp="formatTimestamp"
      :quick-open-visible="quickOpenVisible"
      :quick-open-query="quickOpenQuery"
      :quick-open-is-action-mode="quickOpenIsActionMode"
      :quick-open-has-text-query="quickOpenHasTextQuery"
      :quick-open-action-groups="quickOpenActionGroups"
      :quick-open-browse-recent-results="quickOpenBrowseRecentResults"
      :quick-open-browse-favorite-results="quickOpenBrowseFavoriteResults"
      :quick-open-browse-action-results="quickOpenBrowseActionResults"
      :quick-open-context-suggestions="quickOpenContextSuggestions"
      :quick-open-results="quickOpenResults"
      :quick-open-palette-categories="quickOpenPaletteCategories"
      :quick-open-active-index="quickOpenActiveIndex"
      :quick-open-tab-menu="quickOpenTabMenu"
      :quick-open-tab-menu-items="quickOpenTabMenuItems"
      :theme-picker-visible="themePickerVisible"
      :theme-picker-query="themePickerQuery"
      :theme-picker-items="themePickerItems"
      :theme-picker-active-index="themePickerActiveIndex"
      :theme-preference="themePreference"
      :settings-visible="settingsModalVisible"
      :available-themes="availableThemes"
      :terminal-preferences="terminalPreferences"
      :editor-preferences="editorPreferences"
      :new-file-modal-visible="newFileModalVisible"
      :new-file-path-input="newFilePathInput"
      :new-file-modal-error="newFileModalError"
      :new-file-template-items="newFileTemplateItems"
      :new-file-template-path="newFileTemplatePath"
      :new-folder-modal-visible="newFolderModalVisible"
      :new-folder-path-input="newFolderPathInput"
      :new-folder-modal-error="newFolderModalError"
      :open-date-modal-visible="openDateModalVisible"
      :open-date-input="openDateInput"
      :open-date-modal-error="openDateModalError"
      :spellcheck-dictionary-modal-visible="spellcheckDictionaryModalVisible"
      :spellcheck-dictionary-workspace-path="filesystem.workingFolderPath.value"
      :spellcheck-dictionary-workspace-label="filesystem.workingFolderPath.value || 'none'"
      :workspace-setup-wizard-visible="workspaceSetupWizardVisible"
      :workspace-setup-wizard-busy="workspaceSetupWizardBusy"
      :design-system-debug-visible="designSystemDebugVisible"
      :shortcuts-modal-visible="shortcutsModalVisible"
      :shortcuts-filter-query="shortcutsFilterQuery"
      :filtered-shortcut-sections="filteredShortcutSections"
      :about-modal-visible="aboutModalVisible"
      :app-version="appVersion"
      @dismiss-toast="filesystem.clearNotification()"
      @close-index-status="closeIndexStatusModal"
      @index-primary-action="onIndexPrimaryAction"
      @update-index-log-filter="indexLogFilter = $event"
      @close-quick-open="closeQuickOpen()"
      @update-quick-open-query="quickOpenQuery = $event"
      @quick-open-keydown="onQuickOpenInputKeydown"
      @quick-open-select-action="runQuickOpenAction"
      @quick-open-select-result="openQuickResult"
      @quick-open-select-palette-result="onQuickOpenSelectPaletteResult"
      @quick-open-set-active-index="setQuickOpenActiveIndex"
      @quick-open-open-tab-menu="openQuickOpenTabMenu"
      @quick-open-close-tab-menu="closeQuickOpenTabMenu"
      @quick-open-set-tab-menu-item-index="setQuickOpenTabMenuItemIndex"
      @quick-open-run-tab-menu-action="onQuickOpenRunTabMenuAction"
      @close-theme-picker="closeThemePickerModal"
      @update-theme-picker-query="themePickerQuery = $event"
      @theme-picker-select="selectThemeFromModal"
      @theme-picker-preview="previewThemePickerItem"
      @theme-picker-keydown="onThemePickerInputKeydown"
      @theme-picker-set-active-index="themePickerActiveIndex = $event"
      @close-settings="closeSettings"
      @settings-set-theme="setThemePreference($event)"
      @update-terminal-preferences="setTerminalPreferences($event)"
      @reset-terminal-preferences="resetTerminalPreferences()"
      @update-editor-preferences="setEditorPreferences($event)"
      @reset-editor-preferences="resetEditorPreferences()"
      @close-new-file="closeNewFileModal"
      @update-new-file-path="newFilePathInput = $event"
      @keydown-new-file="onNewFileInputKeydown"
      @select-new-file-template="newFileTemplatePath = $event"
      @submit-new-file="submitNewFileFromModal"
      @close-new-folder="closeNewFolderModal"
      @update-new-folder-path="newFolderPathInput = $event"
      @keydown-new-folder="onNewFolderInputKeydown"
      @submit-new-folder="submitNewFolderFromModal"
      @close-open-date="closeOpenDateModal"
      @update-open-date="openDateInput = $event"
      @keydown-open-date="onOpenDateInputKeydown"
      @submit-open-date="submitOpenDateFromModal"
      @close-spellcheck-dictionary="closeSpellcheckDictionaryModal"
      @cancel-workspace-setup-wizard="workspaceRouting.closeWorkspaceSetupWizard()"
      @submit-workspace-setup-wizard="void workspaceRouting.applyWorkspaceSetupWizard($event)"
      @close-design-system-debug="closeDesignSystemDebugModal"
      @close-shortcuts="closeShortcutsModal"
      @update-shortcuts-filter-query="shortcutsFilterQuery = $event"
      @close-about="closeAboutModal"
    />
  </div>
</template>

<style>
.ide-root {
  height: 100vh;
  display: flex;
  flex-direction: column;
  background: var(--app-bg);
  color: var(--text-main);
}

.workspace-stack {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.tabs-row {
  min-width: 0;
  flex: 1;
  height: 100%;
}

.tab-scroll {
  display: flex;
  align-items: stretch;
  overflow-x: auto;
  height: 100%;
  background: var(--tab-strip-bg);
}

.tab-item {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  border: 0;
  border-right: 1px solid var(--tab-border);
  border-bottom: 2px solid transparent;
  background: var(--tab-bg);
  color: var(--tab-text);
  min-width: 140px;
  max-width: 220px;
  padding: 0 12px;
  font-size: 12px;
}

.tab-item.active {
  border: 1px solid var(--tab-active-border);
  border-bottom-color: var(--tab-active-bottom);
  background: var(--tab-active-bg);
  color: var(--tab-active-text);
  font-weight: 600;
  margin-bottom: -1px;
}

.tab-item:not(.active):hover {
  color: var(--tab-hover-text);
  background: var(--tab-hover-bg);
}

.tab-name {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  flex: 1;
  text-align: left;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.tab-state {
  width: 10px;
  text-align: center;
}

.tab-close {
  border: 0;
  background: transparent;
  color: inherit;
  padding: 0;
  width: 16px;
  height: 16px;
  font-size: 12px;
}

.tab-close svg {
  width: 12px;
  height: 12px;
}

.tab-empty {
  display: inline-flex;
  align-items: center;
  padding: 0 12px;
  color: var(--text-soft);
  font-size: 12px;
}

.toolbar-icon-btn {
  width: 28px;
  height: 28px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: var(--text-soft);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  transition:
    background-color 140ms ease,
    border-color 140ms ease,
    color 140ms ease,
    box-shadow 140ms ease,
    transform 90ms ease;
}

.toolbar-icon-btn:hover:not(:disabled) {
  border-color: color-mix(in srgb, var(--border-strong) 82%, transparent);
  background: color-mix(in srgb, var(--surface-bg) 62%, var(--accent-soft));
  color: var(--menu-text-strong);
  box-shadow: inset 0 1px 0 color-mix(in srgb, white 50%, transparent);
}

.toolbar-icon-btn:active:not(:disabled) {
  border-color: color-mix(in srgb, var(--accent) 36%, var(--border-strong));
  background: color-mix(in srgb, var(--accent-soft) 76%, var(--surface-bg));
  color: var(--text-main);
  transform: translateY(1px);
}

.toolbar-icon-btn:disabled {
  opacity: 0.45;
  cursor: default;
  pointer-events: none;
}

.toolbar-icon-btn.active {
  border-color: var(--button-active-border);
  background: var(--button-active-bg);
  color: var(--button-active-text);
  box-shadow: inset 0 1px 0 color-mix(in srgb, white 55%, transparent);
}

.toolbar-icon-btn svg {
  width: 14px;
  height: 14px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.4;
}

.body-row {
  flex: 1;
  min-height: 0;
  display: flex;
  overflow: hidden;
}

.workspace-column {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.workspace-row {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
}

.tool-input {
  width: 100%;
  height: 30px;
  border: 1px solid var(--input-border);
  border-radius: 4px;
  background: var(--input-bg);
  color: var(--input-text);
  padding: 0 8px;
  font-size: 12px;
}

.tool-input:disabled {
  background: var(--modal-disabled-bg);
  color: var(--modal-disabled-text);
  cursor: not-allowed;
}

.tool-input::placeholder {
  color: var(--input-placeholder);
}

.splitter {
  width: 2px;
  flex: 0 0 2px;
  position: relative;
  cursor: col-resize;
  background: var(--shell-chrome-bg);
}

.splitter::before {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  left: 50%;
  width: 1px;
  background: var(--shell-splitter);
  opacity: 0;
  transform: translateX(-50%);
  transition: opacity 120ms ease;
}

.splitter:hover::before {
  opacity: 0.45;
}

.splitter:active::before {
  opacity: 0.7;
}

.center-area {
  flex: 1;
  min-width: 0;
  min-height: 0;
  background: var(--shell-chrome-bg);
}

.toast {
  position: fixed;
  right: 12px;
  bottom: 34px;
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 6px 8px;
  border-radius: 4px;
  font-size: 12px;
  border: 1px solid transparent;
  z-index: 80;
}

.toast-error {
  border-color: var(--toast-error-border);
  background: var(--toast-error-bg);
  color: var(--toast-error-text);
}

.toast-success {
  border-color: var(--toast-success-border);
  background: var(--toast-success-bg);
  color: var(--toast-success-text);
}

.toast-info {
  border-color: var(--toast-info-border);
  background: var(--toast-info-bg);
  color: var(--toast-info-text);
}

.toast-close {
  border: 0;
  background: transparent;
  color: currentColor;
  font-size: 13px;
  line-height: 1;
  cursor: pointer;
  opacity: 0.85;
}

.toast-close:hover {
  opacity: 1;
}

.modal-overlay {
  position: fixed;
  inset: 0;
  background: var(--modal-backdrop);
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding-top: 80px;
  z-index: 60;
}

.modal {
  width: min(760px, calc(100vw - 32px));
  border: 1px solid var(--modal-border);
  background: var(--modal-bg);
  border-radius: var(--modal-radius);
  padding: 10px;
}

.confirm-modal:not(.index-status-modal):not(.spellcheck-dictionary-modal) {
  width: min(560px, calc(100vw - 32px));
}

.confirm-title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--modal-title);
}

.confirm-text {
  margin: 10px 0 12px;
  font-size: 13px;
  color: var(--modal-copy);
}

.modal-field-label {
  display: block;
  margin: 8px 0 4px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.01em;
  color: var(--modal-copy);
}

.modal-field-hint {
  margin: 6px 0 10px;
  font-size: 11px;
  color: var(--modal-copy);
}

.modal-input-error {
  margin: 8px 0 0;
  font-size: 12px;
  color: var(--modal-danger-text);
}

.confirm-path {
  margin: 4px 0;
  font-size: 12px;
  color: var(--text-soft);
}

.confirm-actions {
  margin-top: 14px;
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.placeholder {
  color: var(--modal-placeholder);
  font-size: 12px;
  padding: 6px;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

</style>
