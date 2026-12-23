<script setup lang="ts">
import { ref } from 'vue'
import SidebarSurface from './SidebarSurface.vue'
import EditorRightPane from '../../../domains/editor/components/EditorRightPane.vue'
import type { SearchMode } from '../../../shared/lib/searchMode'
import type { FavoriteEntry } from '../../../shared/api/apiTypes'
import type { PathMove } from '../../../shared/api/apiTypes'

/**
 * Module: AppShellWorkspaceSurface
 *
 * Purpose:
 * - Own the shell workspace layout so `App.vue` only wires data and actions.
 *
 * Boundary:
 * - The parent owns editor state and shell orchestration.
 * - This surface only assembles the sidebar, editor column, splitters, and
 *   right pane.
 */

type SearchHit = { path: string; snippet: string; score: number }
type SearchResultGroup = { path: string; items: SearchHit[] }
type HeadingNode = { level: 1 | 2 | 3; text: string }
type PropertyPreviewRow = { key: string; value: string }
type MetadataRow = { label: string; value: string }

export type AppShellWorkspaceSurfaceExposed = {
  revealPathInView: (
    path: string,
    options?: { focusTree?: boolean; behavior?: ScrollBehavior }
  ) => Promise<void>
  getSelectedFilePath: () => string | null
}

defineProps<{
  floatingPanel: 'left' | 'right' | null
  canPin: boolean
  sidebarVisible: boolean
  noteOpenTarget?: (path: string) => 'existing' | 'new' | 'split'
  sidebarMode: 'explorer' | 'favorites' | 'search'
  workingFolderPath: string
  hasWorkspace: boolean
  leftPaneWidth: number
  rightPaneVisible: boolean
  rightPaneWidth: number
  activeFilePath: string
  activeNoteTitle: string
  activeStateLabel: string
  activeNoteSourceToggleLabel?: string
  pageProtected?: boolean
  pageLocked?: boolean
  canProtectPage?: boolean
  backlinkCount: number
  indexingState: 'indexed' | 'indexing' | 'out_of_sync'
  favoriteItems: FavoriteEntry[]
  favoritesLoading: boolean
  searchQuery: string
  globalSearchMode: SearchMode
  searchModeOptions: Array<{ mode: SearchMode; label: string }>
  hasSearched: boolean
  searchLoading: boolean
  groupedSearchResults: SearchResultGroup[]
  toRelativePath: (path: string) => string
  parseSearchSnippet: (snippet: string) => Array<{ text: string; highlighted: boolean }>
  canToggleFavorite: boolean
  isFavorite: boolean
  outline: HeadingNode[]
  backlinks: string[]
  backlinksLoading: boolean
  backlinksError: string
  metadataRows: MetadataRow[]
  canEditProperties?: boolean
  propertiesPreview: PropertyPreviewRow[]
  propertyParseErrorCount: number
  canUndo?: boolean
  knownFilePaths?: string[]
}>()

const emit = defineEmits<{
  togglePin: []
  dismissPanel: []
  setSidebarMode: [mode: 'explorer' | 'favorites' | 'search']
  explorerOpen: [path: string]
  explorerSplit: [path: string]
  editProperty: [key: string]
  explorerPathRenamed: [payload: { from: string; to: string }]
  explorerPathsMoved: [moves: PathMove[]]
  explorerPathsDeleted: [paths: string[]]
  explorerRequestCreate: [payload: { parentPath: string; entryKind: 'file' | 'folder' }]
  explorerSelection: [paths: string[]]
  explorerError: [message: string]
  explorerConvertToWord: [path: string]
  explorerUndo: []
  favoritesOpen: [path: string]
  favoritesRemove: [path: string]
  selectWorkingFolder: []
  updateSearchQuery: [value: string]
  runGlobalSearch: []
  selectGlobalSearchMode: [mode: SearchMode]
  openSearchResult: [hit: SearchHit]
  resizeStart: [side: 'left' | 'right', event: MouseEvent]
  paneTabClick: [payload: { paneId: string; tabId: string }]
  paneTabClose: [payload: { paneId: string; tabId: string }]
  paneTabCloseOthers: [payload: { paneId: string; tabId: string }]
  paneTabCloseAll: [payload: { paneId: string }]
  paneFocus: [payload: { paneId: string }]
  paneRequestMoveTab: [payload: { paneId: string; direction: 'next' | 'previous' }]
  status: [payload: { path: string; dirty: boolean; saving: boolean; saveError: string }]
  pathRenamed: [payload: { from: string; to: string; manual: boolean }]
  outline: [payload: HeadingNode[]]
  properties: [payload: { path: string; items: Array<{ key: string; value: string }>; parseErrorCount: number }]
  openNote: [path: string]
  launchpadOpenWorkspace: []
  launchpadOpenWizard: []
  launchpadOpenCommandPalette: []
  launchpadOpenShortcuts: []
  launchpadOpenRecentWorkspace: [path: string]
  launchpadOpenToday: []
  launchpadOpenQuickOpen: []
  launchpadCreateNote: []
  launchpadOpenRecentNote: [path: string]
  launchpadQuickStart: [kind: 'today' | 'command-palette']
  toggleFavorite: []
  activeNoteOpenHistory: []
  pageProtectionAction: [action: 'protect' | 'unprotect' | 'change' | 'lock']
  activeNoteToggleSourceMode: []
  outlineClick: [payload: { index: number; heading: HeadingNode }]
  backlinkOpen: [path: string]
}>()

const sidebarRef = ref<InstanceType<typeof SidebarSurface> | null>(null)

function revealPathInView(
  path: string,
  options?: { focusTree?: boolean; behavior?: ScrollBehavior }
): Promise<void> {
  return sidebarRef.value?.revealPathInView(path, options) ?? Promise.resolve()
}

/** First file selected in the explorer sidebar, or null. */
function getSelectedFilePath(): string | null {
  return sidebarRef.value?.getSelectedFilePath() ?? null
}

defineExpose<AppShellWorkspaceSurfaceExposed>({
  revealPathInView,
  getSelectedFilePath
})
</script>

<template>
  <div class="body-row" :class="{ 'floating-left': floatingPanel === 'left' }">
    <SidebarSurface
      :note-open-target="noteOpenTarget"
      @explorer-split="emit('explorerSplit', $event); floatingPanel === 'left' && emit('dismissPanel')"
      ref="sidebarRef"
      :sidebar-visible="sidebarVisible"
      :sidebar-mode="sidebarMode"
      :working-folder-path="workingFolderPath"
      :has-workspace="hasWorkspace"
      :left-pane-width="leftPaneWidth"
      :active-file-path="activeFilePath"
      :favorite-items="favoriteItems"
      :favorites-loading="favoritesLoading"
      :search-query="searchQuery"
      :global-search-mode="globalSearchMode"
      :search-mode-options="searchModeOptions"
      :has-searched="hasSearched"
      :search-loading="searchLoading"
      :grouped-search-results="groupedSearchResults"
      :to-relative-path="toRelativePath"
      :parse-search-snippet="parseSearchSnippet"
      :can-undo="canUndo"
      :known-file-paths="knownFilePaths"
      @set-sidebar-mode="emit('setSidebarMode', $event)"
      @explorer-open="emit('explorerOpen', $event); floatingPanel === 'left' && emit('dismissPanel')"
      @explorer-path-renamed="emit('explorerPathRenamed', $event)"
      @explorer-paths-moved="emit('explorerPathsMoved', $event)"
      @explorer-paths-deleted="emit('explorerPathsDeleted', $event)"
      @explorer-request-create="emit('explorerRequestCreate', $event)"
      @explorer-selection="emit('explorerSelection', $event)"
      @explorer-error="emit('explorerError', $event)"
      @explorer-convert-to-word="emit('explorerConvertToWord', $event)"
      @explorer-undo="emit('explorerUndo')"
      @favorites-open="emit('favoritesOpen', $event); floatingPanel === 'left' && emit('dismissPanel')"
      @favorites-remove="emit('favoritesRemove', $event)"
      @select-working-folder="emit('selectWorkingFolder')"
      @update-search-query="emit('updateSearchQuery', $event)"
      @run-global-search="emit('runGlobalSearch')"
      @select-global-search-mode="emit('selectGlobalSearchMode', $event)"
      @open-search-result="emit('openSearchResult', $event); floatingPanel === 'left' && emit('dismissPanel')"
    />

    <section class="workspace-column">
      <div class="workspace-row">
        <div
          v-if="sidebarVisible && floatingPanel !== 'left'"
          class="splitter"
          @mousedown="emit('resizeStart', 'left', $event)"
        ></div>

        <main class="center-area">
          <slot name="center" />
        </main>

        <div
          v-if="rightPaneVisible && floatingPanel !== 'right'"
          class="splitter"
          @mousedown="emit('resizeStart', 'right', $event)"
        ></div>

        <EditorRightPane
          v-if="rightPaneVisible"
          :width="rightPaneWidth"
          :floating="floatingPanel === 'right'"
          :can-pin="canPin"
          @toggle-pin="emit('togglePin')"
          @dismiss="emit('dismissPanel')"
          :active-note-path="activeFilePath"
          :active-note-title="activeNoteTitle"
          :active-state-label="activeStateLabel"
          :active-note-source-toggle-label="activeNoteSourceToggleLabel"
          :page-protected="pageProtected"
          :page-locked="pageLocked"
          :can-protect-page="canProtectPage"
          :backlink-count="backlinkCount"
          :indexing-state="indexingState"
          :can-toggle-favorite="canToggleFavorite"
          :is-favorite="isFavorite"
          :outline="outline"
          :backlinks="backlinks"
          :backlinks-loading="backlinksLoading"
          :backlinks-error="backlinksError"
          :metadata-rows="metadataRows"
          :properties-preview="propertiesPreview"
          :can-edit-properties="canEditProperties"
          @edit-property="emit('editProperty', $event); floatingPanel === 'right' && emit('dismissPanel')"
          :property-parse-error-count="propertyParseErrorCount"
          :to-relative-path="toRelativePath"
          @toggle-favorite="emit('toggleFavorite')"
          @open-note-history="emit('activeNoteOpenHistory')"
          @page-protection-action="emit('pageProtectionAction', $event)"
          @active-note-toggle-source-mode="emit('activeNoteToggleSourceMode')"
          @outline-click="emit('outlineClick', $event); floatingPanel === 'right' && emit('dismissPanel')"
          @backlink-open="emit('backlinkOpen', $event); floatingPanel === 'right' && emit('dismissPanel')"
        />
      </div>
      <slot name="terminal" />
    </section>
  </div>
</template>

<style scoped>
.body-row { position: relative; }
.floating-left :deep(.left-sidebar) {
  position: absolute;
  inset: 0 auto 0 44px;
  max-width: calc(100% - 44px);
  z-index: 45;
  box-shadow: var(--menu-shadow);
}
</style>
