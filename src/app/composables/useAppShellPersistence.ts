import { ref, watch, type Ref } from 'vue'
import { serializeLayout, type MultiPaneLayout } from './useMultiPaneWorkspaceState'
import type { SidebarMode } from './useWorkspaceState'
import type { ThemePreference } from './useAppTheme'
import {
  clampEditorZoom,
  readPersistedEditorZoom,
  readPersistedSidebarMode,
  type AppShellStorageKeys
} from '../lib/appShellPersistence'

/**
 * Module: useAppShellPersistence
 *
 * Purpose:
 * - Own shell bootstrap and persistence side effects in one place.
 * - Keep App.vue focused on orchestration and rendering.
 */

/** Theme preference and lifecycle callbacks persisted by the shell. */
export type UseAppShellPersistenceThemePort = {
  themePreference: Ref<ThemePreference>
  loadThemePreference: () => void
  persistThemePreference: () => void
  applyTheme: () => void
}

/** Workspace UI preference synchronized with session storage. */
export type UseAppShellPersistenceWorkspacePort = {
  sidebarMode: Ref<SidebarMode>
}

/** Existing shell state and storage keys; the controller owns the shared zoom ref. */
export type UseAppShellPersistenceOptions = {
  theme: UseAppShellPersistenceThemePort
  workspace: UseAppShellPersistenceWorkspacePort
  layout: Ref<MultiPaneLayout>
  storageKeys: AppShellStorageKeys
}

/**
 * Owns shell persistence wiring and the editor zoom ref shared with chrome actions.
 * Zoom synchronization reads the editor when available and otherwise uses stored defaults;
 * it does not persist previews or write a new preference while hydrating.
 */
export function useAppShellPersistence(options: UseAppShellPersistenceOptions) {
  const editorZoom = ref(1)

  function loadSavedSidebarMode() {
    if (typeof window === 'undefined') return
    const mode = readPersistedSidebarMode(options.storageKeys.sidebarMode)
    if (mode) {
      options.workspace.sidebarMode.value = mode
    }
  }

  function syncEditorZoom(getZoom?: () => number) {
    const viaEditor = getZoom?.()
    if (typeof viaEditor === 'number' && Number.isFinite(viaEditor)) {
      editorZoom.value = clampEditorZoom(viaEditor)
      return
    }
    editorZoom.value = readPersistedEditorZoom(options.storageKeys.editorZoom)
  }

  function initializeShellPersistence() {
    options.theme.loadThemePreference()
    loadSavedSidebarMode()
    options.theme.applyTheme()
    syncEditorZoom()
  }

  watch(
    () => options.theme.themePreference.value,
    () => {
      options.theme.persistThemePreference()
      options.theme.applyTheme()
    }
  )

  watch(
    () => options.workspace.sidebarMode.value,
    (mode) => {
      if (typeof window === 'undefined') return
      window.sessionStorage.setItem(options.storageKeys.sidebarMode, mode)
    }
  )

  watch(
    () => options.layout.value,
    (layout) => {
      if (typeof window === 'undefined') return
      window.sessionStorage.setItem(options.storageKeys.multiPane, JSON.stringify(serializeLayout(layout)))
    },
    { deep: true }
  )

  return {
    editorZoom,
    initializeShellPersistence,
    syncEditorZoom
  }
}
