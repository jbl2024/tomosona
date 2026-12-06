/** Owns theme-picker state, keyboard selection, preview rollback and focus lifecycle. */
import { nextTick, ref, watch, type Ref } from 'vue'
import type { ThemePickerItem } from '../lib/appShellPresentation'
import type { ThemePreference } from './useAppTheme'

/** Theme services and shell focus/navigation callbacks used by the picker. */
export type AppThemePickerOptions = {
  themePreference: Ref<ThemePreference>
  /** Reads the list derived from the owned query when selection or visibility changes. */
  getItems: () => readonly ThemePickerItem[]
  isQuickOpenVisible: () => boolean
  closeQuickOpen: (restoreFocus: boolean) => void
  closeOverflowMenu: () => void
  rememberFocusBeforeModalOpen: () => void
  restoreFocusAfterModalClose: () => void
  focusThemePickerInput: () => void
  scrollThemePickerActiveItemIntoView: () => void
  applyTheme: () => void
  applyThemePreview: (theme: ThemePreference) => void
}

/** Tracks transient previews separately from the persisted preference and rolls them back on cancel. */
export function useAppThemePicker(options: AppThemePickerOptions) {
  const state = {
    themePickerVisible: ref(false),
    themePickerQuery: ref(''),
    themePickerActiveIndex: ref(0),
    themePickerHasPreview: ref(false),
  }
  function syncThemePickerActiveIndex() {
    if (options.getItems().length <= 0) {
      state.themePickerActiveIndex.value = 0
      return
    }
    if (
      state.themePickerActiveIndex.value < 0 ||
      state.themePickerActiveIndex.value >= options.getItems().length
    ) {
      state.themePickerActiveIndex.value = 0
    }
  }

  function previewThemePickerItem(next: ThemePreference) {
    state.themePickerHasPreview.value = true
    options.applyThemePreview(next)
  }

  function previewThemePickerItemAtIndex(index: number) {
    const item = options.getItems()[index]
    if (!item) return
    previewThemePickerItem(item.id)
  }

  function moveThemePickerSelection(delta: number) {
    const count = options.getItems().length
    if (!count) return
    state.themePickerActiveIndex.value = (
      state.themePickerActiveIndex.value + delta + count
    ) % count
    previewThemePickerItemAtIndex(state.themePickerActiveIndex.value)
  }

  async function openThemePickerModal() {
    options.rememberFocusBeforeModalOpen()
    state.themePickerVisible.value = true
    state.themePickerQuery.value = ''
    state.themePickerActiveIndex.value = 0
    state.themePickerHasPreview.value = false
    await nextTick()
    options.focusThemePickerInput()
  }

  function closeThemePickerModal(restoreTheme = true) {
    if (restoreTheme && state.themePickerHasPreview.value) {
      options.applyTheme()
    }
    state.themePickerVisible.value = false
    state.themePickerQuery.value = ''
    state.themePickerActiveIndex.value = 0
    state.themePickerHasPreview.value = false
    void nextTick(() => {
      options.restoreFocusAfterModalClose()
    })
  }

  function selectThemeFromModal(next: ThemePreference) {
    options.themePreference.value = next
    closeThemePickerModal(false)
  }

  function onThemePickerEnter() {
    const item = options.getItems()[state.themePickerActiveIndex.value]
    if (!item) return
    selectThemeFromModal(item.id)
  }

  function onThemePickerInputKeydown(event: KeyboardEvent) {
    if (event.metaKey && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      event.stopPropagation()
      return
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      event.stopPropagation()
      moveThemePickerSelection(1)
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      event.stopPropagation()
      moveThemePickerSelection(-1)
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      event.stopPropagation()
      onThemePickerEnter()
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      closeThemePickerModal()
    }
  }

  function openThemePickerFromOverflow() {
    options.closeOverflowMenu()
    void openThemePickerModal()
  }

  function openThemePickerFromPalette() {
    if (options.isQuickOpenVisible()) {
      options.closeQuickOpen(false)
    }
    void openThemePickerModal()
    return true
  }

  function setThemeFromPalette(next: ThemePreference) {
    options.themePreference.value = next
    return true
  }
  watch(state.themePickerQuery, () => {
    state.themePickerActiveIndex.value = 0
  })

  watch(state.themePickerActiveIndex, () => {
    syncThemePickerActiveIndex()
    options.scrollThemePickerActiveItemIntoView()
  })

  watch(state.themePickerVisible, (visible) => {
    if (!visible) return
    syncThemePickerActiveIndex()
    options.scrollThemePickerActiveItemIntoView()
  })

  return {
    ...state,
    moveThemePickerSelection,
    syncThemePickerActiveIndex,
    previewThemePickerItem,
    previewThemePickerItemAtIndex,
    openThemePickerModal,
    closeThemePickerModal,
    selectThemeFromModal,
    onThemePickerEnter,
    onThemePickerInputKeydown,
    openThemePickerFromOverflow,
    openThemePickerFromPalette,
    setThemeFromPalette,
  }
}
