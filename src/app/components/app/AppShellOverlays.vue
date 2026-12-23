<script setup lang="ts">
import QuickOpenModal from './QuickOpenModal.vue'
import ThemePickerModal from './ThemePickerModal.vue'
import IndexStatusModal from './IndexStatusModal.vue'
import WorkspaceSpellcheckDictionaryModal from './WorkspaceSpellcheckDictionaryModal.vue'
import WorkspaceEntryModals from './WorkspaceEntryModals.vue'
import WorkspaceSetupWizardModal from './WorkspaceSetupWizardModal.vue'
import DesignSystemDebugModal from './DesignSystemDebugModal.vue'
import ShortcutsModal from './ShortcutsModal.vue'
import AboutModal from './AboutModal.vue'
import SettingsModal from './SettingsModal.vue'
import type { IndexActivityRow, IndexLogFilter } from '../../lib/indexActivity'
import type { ThemePickerItem } from '../../lib/appShellPresentation'
import type {
  PaletteResult,
  PaletteResultCategory,
  PaletteTabActionId,
  QuickOpenActionGroup,
  QuickOpenBrowseAction,
  QuickOpenResult,
  QuickOpenTabMenu,
  QuickOpenTabMenuItem
} from '../../composables/useAppQuickOpen'
import type { ThemePreference } from '../../composables/useAppTheme'
import type { TerminalPreferences } from '../../composables/useAppTerminalPreferences'
import type { EditorPreferences } from '../../composables/useAppEditorPreferences'
import type { AppThemeDefinition } from '../../../shared/lib/themeRegistry'
import type { WorkspaceSetupOption, WorkspaceSetupUseCase } from '../../lib/workspaceSetupWizard'
import type { NewNoteTemplateDropdownItem } from '../../lib/newNoteTemplates'

/**
 * Module: AppShellOverlays
 *
 * Purpose:
 * - Keep the app-shell overlays and modal stack out of `App.vue`.
 *
 * Boundary:
 * - The parent still owns the actual workflow state.
 * - This component only assembles the modal stack and forwards interactions.
 */

defineProps<{
  toastMessage: string
  toastTone: 'info' | 'success' | 'warning' | 'error'
  toRelativePath: (path: string) => string
  indexStatusModalVisible: boolean
  indexRunning: boolean
  indexStatusBusy: boolean
  indexStatusBadgeLabel: string
  indexStatusBadgeClass: string
  indexShowProgressBar: boolean
  indexProgressPercent: number
  indexProgressLabel: string
  indexProgressSummary: string
  indexRunCurrentPath: string
  indexCurrentOperationLabel: string
  indexCurrentOperationDetail: string
  indexCurrentOperationPath: string
  indexCurrentOperationStatusLabel: string
  indexAlert: { level: 'error' | 'warning'; title: string; message: string } | null
  indexProcessedNotesCount: number
  indexNotesTotalCount: number
  indexNotesTotalLoading: boolean
  lastRunFinishedAtMs: number | null
  lastRunTitle: string
  lastRunDurationMs: number | null
  indexLogFilter: IndexLogFilter
  filteredIndexActivityRows: IndexActivityRow[]
  indexErrorCount: number
  indexSlowCount: number
  indexActionLabel: string
  formatDurationMs: (value: number | null) => string
  formatTimestamp: (value: number | null) => string
  quickOpenVisible: boolean
  quickOpenQuery: string
  quickOpenIsActionMode: boolean
  quickOpenHasTextQuery: boolean
  quickOpenActionGroups: QuickOpenActionGroup[]
  quickOpenBrowseRecentResults: QuickOpenResult[]
  quickOpenBrowseFavoriteResults: QuickOpenResult[]
  quickOpenBrowseActionResults: QuickOpenBrowseAction[]
  quickOpenContextSuggestions: QuickOpenBrowseAction[]
  quickOpenResults: QuickOpenResult[]
  quickOpenPaletteCategories: PaletteResultCategory[]
  quickOpenActiveIndex: number
  quickOpenTabMenu: QuickOpenTabMenu | null
  quickOpenTabMenuItems: QuickOpenTabMenuItem[]
  themePickerVisible: boolean
  themePickerQuery: string
  themePickerItems: ThemePickerItem[]
  themePickerActiveIndex: number
  themePreference: ThemePreference
  settingsVisible: boolean
  availableThemes: readonly AppThemeDefinition[]
  terminalPreferences: TerminalPreferences
  editorPreferences: EditorPreferences
  newFileModalVisible: boolean
  folderSuggestions?: string[]
  newFilePathInput: string
  newFileModalError: string
  newFileTemplateItems: NewNoteTemplateDropdownItem[]
  newFileTemplatePath: string
  newFolderModalVisible: boolean
  newFolderPathInput: string
  newFolderModalError: string
  openDateModalVisible: boolean
  openDateInput: string
  openDateModalError: string
  spellcheckDictionaryModalVisible: boolean
  spellcheckDictionaryWorkspacePath: string
  spellcheckDictionaryWorkspaceLabel: string
  workspaceSetupWizardVisible: boolean
  workspaceSetupWizardBusy: boolean
  designSystemDebugVisible: boolean
  shortcutsModalVisible: boolean
  shortcutsFilterQuery: string
  filteredShortcutSections: Array<{ title: string; items: Array<{ keys: string; action: string }> }>
  aboutModalVisible: boolean
  appVersion: string
}>()

const emit = defineEmits<{
  dismissToast: []
  closeIndexStatus: []
  indexPrimaryAction: []
  updateIndexLogFilter: [value: IndexLogFilter]
  closeQuickOpen: []
  updateQuickOpenQuery: [value: string]
  quickOpenKeydown: [event: KeyboardEvent]
  quickOpenSelectAction: [id: string]
  quickOpenSelectResult: [item: QuickOpenResult]
  quickOpenSelectPaletteResult: [result: PaletteResult]
  quickOpenSetActiveIndex: [index: number]
  quickOpenOpenTabMenu: [path: string, title: string]
  quickOpenCloseTabMenu: []
  quickOpenSetTabMenuItemIndex: [index: number]
  quickOpenRunTabMenuAction: [menu: QuickOpenTabMenu, action: PaletteTabActionId]
  closeThemePicker: []
  updateThemePickerQuery: [value: string]
  themePickerSelect: [value: ThemePreference]
  themePickerPreview: [value: ThemePreference]
  themePickerKeydown: [event: KeyboardEvent]
  themePickerSetActiveIndex: [index: number]
  closeSettings: []
  settingsSetTheme: [value: ThemePreference]
  updateTerminalPreferences: [value: Partial<TerminalPreferences>]
  resetTerminalPreferences: []
  updateEditorPreferences: [value: Partial<EditorPreferences>]
  resetEditorPreferences: []
  closeNewFile: []
  updateNewFilePath: [value: string]
  keydownNewFile: [event: KeyboardEvent]
  selectNewFileTemplate: [value: string]
  submitNewFile: []
  closeNewFolder: []
  updateNewFolderPath: [value: string]
  keydownNewFolder: [event: KeyboardEvent]
  submitNewFolder: []
  closeOpenDate: []
  updateOpenDate: [value: string]
  keydownOpenDate: [event: KeyboardEvent]
  submitOpenDate: []
  closeSpellcheckDictionary: []
  cancelWorkspaceSetupWizard: []
  submitWorkspaceSetupWizard: [payload: { useCase: WorkspaceSetupUseCase; options: WorkspaceSetupOption[] }]
  closeDesignSystemDebug: []
  closeShortcuts: []
  updateShortcutsFilterQuery: [value: string]
  closeAbout: []
}>()
</script>

<template>
  <div
    v-if="toastMessage"
    class="toast"
    :class="`toast-${toastTone}`"
    role="status"
    aria-live="polite"
  >
    <span>{{ toastMessage }}</span>
    <button type="button" class="toast-close" aria-label="Dismiss notification" @click="emit('dismissToast')">
      ×
    </button>
  </div>

  <IndexStatusModal
    :visible="indexStatusModalVisible"
    :running="indexRunning"
    :busy="indexStatusBusy"
    :badge-label="indexStatusBadgeLabel"
    :badge-class="indexStatusBadgeClass"
    :show-progress-bar="indexShowProgressBar"
    :progress-percent="indexProgressPercent"
    :progress-label="indexProgressLabel"
    :progress-summary="indexProgressSummary"
    :current-path-label="indexRunCurrentPath ? toRelativePath(indexRunCurrentPath) : ''"
    :current-operation-label="indexCurrentOperationLabel"
    :current-operation-detail="indexCurrentOperationDetail"
    :current-operation-path="indexCurrentOperationPath"
    :current-operation-status-label="indexCurrentOperationStatusLabel"
    :alert="indexAlert"
    :processed-notes-count="indexProcessedNotesCount"
    :notes-total-count="indexNotesTotalCount"
    :notes-total-loading="indexNotesTotalLoading"
    :last-run-finished-at-ms="lastRunFinishedAtMs"
    :last-run-title="lastRunTitle"
    :last-run-duration-ms="lastRunDurationMs"
    :log-filter="indexLogFilter"
    :filtered-rows="filteredIndexActivityRows"
    :error-count="indexErrorCount"
    :slow-count="indexSlowCount"
    :action-label="indexActionLabel"
    :format-duration-ms="formatDurationMs"
    :format-timestamp="formatTimestamp"
    @close="emit('closeIndexStatus')"
    @action="emit('indexPrimaryAction')"
    @update:log-filter="emit('updateIndexLogFilter', $event)"
  />

  <WorkspaceSpellcheckDictionaryModal
    :visible="spellcheckDictionaryModalVisible"
    :workspace-path="spellcheckDictionaryWorkspacePath"
    :workspace-label="spellcheckDictionaryWorkspaceLabel"
    @close="emit('closeSpellcheckDictionary')"
  />

  <QuickOpenModal
    :visible="quickOpenVisible"
    :query="quickOpenQuery"
    :is-action-mode="quickOpenIsActionMode"
    :has-text-query="quickOpenHasTextQuery"
    :action-groups="quickOpenActionGroups"
    :recent-results="quickOpenBrowseRecentResults"
    :browse-action-results="quickOpenBrowseActionResults"
    :suggestion-results="quickOpenContextSuggestions"
    :favorite-results="quickOpenBrowseFavoriteResults"
    :file-results="quickOpenResults"
    :categories="quickOpenPaletteCategories"
    :active-index="quickOpenActiveIndex"
    :tab-menu="quickOpenTabMenu"
    :tab-menu-items="quickOpenTabMenuItems"
    @close="emit('closeQuickOpen')"
    @update:query="emit('updateQuickOpenQuery', $event)"
    @keydown="emit('quickOpenKeydown', $event)"
    @select-action="emit('quickOpenSelectAction', $event)"
    @select-result="emit('quickOpenSelectResult', $event)"
    @select-palette-result="emit('quickOpenSelectPaletteResult', $event)"
    @set-active-index="emit('quickOpenSetActiveIndex', $event)"
    @open-tab-menu="(path, title) => emit('quickOpenOpenTabMenu', path, title)"
    @close-tab-menu="emit('quickOpenCloseTabMenu')"
    @set-tab-menu-item-index="emit('quickOpenSetTabMenuItemIndex', $event)"
    @run-tab-menu-action="(menu, action) => emit('quickOpenRunTabMenuAction', menu, action)"
  />

  <ThemePickerModal
    :visible="themePickerVisible"
    :query="themePickerQuery"
    :items="themePickerItems"
    :active-index="themePickerActiveIndex"
    :selected-preference="themePreference"
    @close="emit('closeThemePicker')"
    @update:query="emit('updateThemePickerQuery', $event)"
    @select="emit('themePickerSelect', $event)"
    @preview="emit('themePickerPreview', $event)"
    @keydown="emit('themePickerKeydown', $event)"
    @set-active-index="emit('themePickerSetActiveIndex', $event)"
  />

  <SettingsModal
    :visible="settingsVisible"
    :theme-preference="themePreference"
    :available-themes="availableThemes"
    :terminal-preferences="terminalPreferences"
    :editor-preferences="editorPreferences"
    @close="emit('closeSettings')"
    @set-theme="emit('settingsSetTheme', $event)"
    @update-terminal-preferences="emit('updateTerminalPreferences', $event)"
    @reset-terminal-preferences="emit('resetTerminalPreferences')"
    @update-editor-preferences="emit('updateEditorPreferences', $event)"
    @reset-editor-preferences="emit('resetEditorPreferences')"
  />

  <WorkspaceEntryModals
    :new-file-visible="newFileModalVisible"
    :folder-suggestions="folderSuggestions"
    :new-file-path-input="newFilePathInput"
    :new-file-error="newFileModalError"
    :new-file-template-items="newFileTemplateItems"
    :new-file-template-path="newFileTemplatePath"
    :new-folder-visible="newFolderModalVisible"
    :new-folder-path-input="newFolderPathInput"
    :new-folder-error="newFolderModalError"
    :open-date-visible="openDateModalVisible"
    :open-date-input="openDateInput"
    :open-date-error="openDateModalError"
    @close-new-file="emit('closeNewFile')"
    @update-new-file-path="emit('updateNewFilePath', $event)"
    @keydown-new-file="emit('keydownNewFile', $event)"
    @select-new-file-template="emit('selectNewFileTemplate', $event)"
    @submit-new-file="emit('submitNewFile')"
    @close-new-folder="emit('closeNewFolder')"
    @update-new-folder-path="emit('updateNewFolderPath', $event)"
    @keydown-new-folder="emit('keydownNewFolder', $event)"
    @submit-new-folder="emit('submitNewFolder')"
    @close-open-date="emit('closeOpenDate')"
    @update-open-date="emit('updateOpenDate', $event)"
    @keydown-open-date="emit('keydownOpenDate', $event)"
    @submit-open-date="emit('submitOpenDate')"
  />

  <WorkspaceSetupWizardModal
    :visible="workspaceSetupWizardVisible"
    :busy="workspaceSetupWizardBusy"
    @cancel="emit('cancelWorkspaceSetupWizard')"
    @submit="emit('submitWorkspaceSetupWizard', $event)"
  />

  <DesignSystemDebugModal
    :visible="designSystemDebugVisible"
    @close="emit('closeDesignSystemDebug')"
  />

  <ShortcutsModal
    :visible="shortcutsModalVisible"
    :filter-query="shortcutsFilterQuery"
    :sections="filteredShortcutSections"
    @close="emit('closeShortcuts')"
    @update:filter-query="emit('updateShortcutsFilterQuery', $event)"
  />

  <AboutModal
    :visible="aboutModalVisible"
    :version="appVersion"
    @close="emit('closeAbout')"
  />
</template>
