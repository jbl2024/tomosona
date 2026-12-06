/** Owns utility modal state and focus handoffs; domain workflows remain in their controllers. */
import { nextTick, ref, type Ref } from 'vue'

/** Groups shell actions reused by modal open/close flows. */
export type AppShellModalsActionPort = {
  rememberFocusBeforeModalOpen: () => void
  restoreFocusAfterModalClose: () => void
  closeOverflowMenu: () => void
}

/** Groups DOM selectors so modal orchestration stays testable and explicit. */
export type AppShellModalsDomPort = {
  focusShortcutsFilterInput: () => void
}

/** Workspace gating and user feedback for workspace-scoped utility modals. */
export type AppShellModalsWorkspacePort = {
  hasWorkspace: Readonly<Ref<boolean>>
  notifyError: (message: string) => void
}

/** Declares the dependencies required by the shell modal orchestrator. */
export type UseAppShellModalsOptions = {
  actionPort: AppShellModalsActionPort
  domPort: AppShellModalsDomPort
  workspacePort: AppShellModalsWorkspacePort
}

/**
 * Owns shell utility modal state and open/close/focus flows.
 *
 * Boundaries:
 * - Keeps focus choreography and small UI resets out of `App.vue`.
 * - Does not own modal business actions like file creation or date submission.
 */
export function useAppShellModals(options: UseAppShellModalsOptions) {
  const { actionPort, domPort } = options
  const statePort = {
    designSystemDebugVisible: ref(false),
    shortcutsModalVisible: ref(false),
    shortcutsFilterQuery: ref(''),
    aboutModalVisible: ref(false),
    workspaceSetupWizardVisible: ref(false),
    workspaceSetupWizardBusy: ref(false),
    settingsModalVisible: ref(false),
    spellcheckDictionaryModalVisible: ref(false),
  }

  function closeWithFocusRestore(assign: () => void) {
    assign()
    void nextTick(() => {
      actionPort.restoreFocusAfterModalClose()
    })
  }

  function openSettings() {
    actionPort.closeOverflowMenu()
    actionPort.rememberFocusBeforeModalOpen()
    statePort.settingsModalVisible.value = true
    return true
  }

  function closeSettings() {
    closeWithFocusRestore(() => { statePort.settingsModalVisible.value = false })
  }

  function openSpellcheckDictionaryModal() {
    if (!options.workspacePort.hasWorkspace.value) {
      options.workspacePort.notifyError('Open a workspace first.')
      return false
    }
    actionPort.rememberFocusBeforeModalOpen()
    statePort.spellcheckDictionaryModalVisible.value = true
    return true
  }

  function closeSpellcheckDictionaryModal() {
    closeWithFocusRestore(() => { statePort.spellcheckDictionaryModalVisible.value = false })
  }

  function openAboutModal() {
    actionPort.rememberFocusBeforeModalOpen()
    statePort.aboutModalVisible.value = true
  }

  function closeAboutModal() {
    closeWithFocusRestore(() => {
      statePort.aboutModalVisible.value = false
    })
  }

  function openShortcutsModal() {
    actionPort.rememberFocusBeforeModalOpen()
    statePort.shortcutsFilterQuery.value = ''
    statePort.shortcutsModalVisible.value = true
    void nextTick(() => {
      domPort.focusShortcutsFilterInput()
    })
  }

  function closeShortcutsModal() {
    closeWithFocusRestore(() => {
      statePort.shortcutsModalVisible.value = false
    })
  }

  function openDesignSystemDebugModal() {
    actionPort.rememberFocusBeforeModalOpen()
    statePort.designSystemDebugVisible.value = true
  }

  function closeDesignSystemDebugModal() {
    closeWithFocusRestore(() => {
      statePort.designSystemDebugVisible.value = false
    })
  }

  async function openWorkspaceSetupWizard() {
    actionPort.rememberFocusBeforeModalOpen()
    statePort.workspaceSetupWizardVisible.value = true
    statePort.workspaceSetupWizardBusy.value = false
    await nextTick()
  }

  function closeWorkspaceSetupWizard() {
    closeWithFocusRestore(() => {
      statePort.workspaceSetupWizardVisible.value = false
      statePort.workspaceSetupWizardBusy.value = false
    })
  }

  function openShortcutsFromOverflow() {
    actionPort.closeOverflowMenu()
    openShortcutsModal()
  }

  function openAboutFromOverflow() {
    actionPort.closeOverflowMenu()
    openAboutModal()
  }

  function openShortcutsFromPalette() {
    openShortcutsModal()
    return true
  }

  return {
    ...statePort,
    openSettings,
    closeSettings,
    openSpellcheckDictionaryModal,
    closeSpellcheckDictionaryModal,
    openAboutModal,
    closeAboutModal,
    openShortcutsModal,
    closeShortcutsModal,
    openDesignSystemDebugModal,
    closeDesignSystemDebugModal,
    openWorkspaceSetupWizard,
    closeWorkspaceSetupWizard,
    openShortcutsFromOverflow,
    openAboutFromOverflow,
    openShortcutsFromPalette,
  }
}
