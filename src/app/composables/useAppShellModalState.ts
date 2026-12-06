import { ref } from 'vue'

/**
 * Module: useAppShellModalState
 *
 * Purpose:
 * - Own the visibility and input state of every shell-level modal and overlay
 *   (quick open, theme picker, settings,
 *   spellcheck dictionary, design-system debug, shortcuts, about, setup wizard).
 *
 * Boundaries:
 * - Pure reactive state container; does not own open/close workflows or
 *   focus choreography (those live in useAppShellModals / useAppModalController).
 */
export function useAppShellModalState() {
  const quickOpenVisible = ref(false)
  const terminalVisible = ref(false)
  const quickOpenQuery = ref('')
  const quickOpenActiveIndex = ref(0)
  const themePickerVisible = ref(false)
  const themePickerQuery = ref('')
  const themePickerActiveIndex = ref(0)
  const themePickerHasPreview = ref(false)
  const settingsModalVisible = ref(false)
  const overflowMenuOpen = ref(false)
  const editorZoom = ref(1)
  const spellcheckDictionaryModalVisible = ref(false)
  const designSystemDebugVisible = ref(false)
  const shortcutsModalVisible = ref(false)
  const aboutModalVisible = ref(false)
  const workspaceSetupWizardVisible = ref(false)
  const workspaceSetupWizardBusy = ref(false)
  const shortcutsFilterQuery = ref('')

  const closeOverflowMenu = () => {
    overflowMenuOpen.value = false
  }

  return {
    quickOpenVisible,
    terminalVisible,
    quickOpenQuery,
    quickOpenActiveIndex,
    themePickerVisible,
    themePickerQuery,
    themePickerActiveIndex,
    themePickerHasPreview,
    settingsModalVisible,
    overflowMenuOpen,
    closeOverflowMenu,
    editorZoom,
    spellcheckDictionaryModalVisible,
    designSystemDebugVisible,
    shortcutsModalVisible,
    aboutModalVisible,
    workspaceSetupWizardVisible,
    workspaceSetupWizardBusy,
    shortcutsFilterQuery,
  }
}
