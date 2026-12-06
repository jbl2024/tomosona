import { ref } from 'vue'

/**
 * Module: useAppShellModalState
 *
 * Purpose:
 * - Own the visibility and input state of every shell-level modal and overlay
 *   (quick open, theme picker, settings, new-file/new-folder/open-date forms,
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
    spellcheckDictionaryModalVisible,
    designSystemDebugVisible,
    shortcutsModalVisible,
    aboutModalVisible,
    workspaceSetupWizardVisible,
    workspaceSetupWizardBusy,
    shortcutsFilterQuery,
  }
}
