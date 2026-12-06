import { nextTick, watch, type Ref } from 'vue'

/** Groups shell modal refs owned by `App.vue` but orchestrated by the shell. */
export type AppShellModalsStatePort = {
  quickOpenVisible: Ref<boolean>
  quickOpenQuery: Ref<string>
  quickOpenActiveIndex: Ref<number>
  quickOpenItemCount: Readonly<Ref<number>>
  designSystemDebugVisible: Ref<boolean>
  shortcutsModalVisible: Ref<boolean>
  shortcutsFilterQuery: Ref<string>
  aboutModalVisible: Ref<boolean>
  workspaceSetupWizardVisible: Ref<boolean>
  workspaceSetupWizardBusy: Ref<boolean>
}

/** Groups shell actions reused by modal open/close flows. */
export type AppShellModalsActionPort = {
  rememberFocusBeforeModalOpen: () => void
  restoreFocusAfterModalClose: () => void
  closeOverflowMenu: () => void
  resetQuickOpenState: (nextQuery?: string) => void
  ensureAllFilesLoaded: () => Promise<void>
  hasAllFilesLoaded: () => boolean
  syncEditorZoom: () => void
}

/** Groups DOM selectors so modal orchestration stays testable and explicit. */
export type AppShellModalsDomPort = {
  focusQuickOpenInput: () => void
  focusShortcutsFilterInput: () => void
  scrollQuickOpenActiveItemIntoView: () => void
}

/** Declares the dependencies required by the shell modal orchestrator. */
export type UseAppShellModalsOptions = {
  statePort: AppShellModalsStatePort
  actionPort: AppShellModalsActionPort
  domPort: AppShellModalsDomPort
}

/**
 * Owns shell modal open/close flows and modal-local UI watchers.
 *
 * Boundaries:
 * - Keeps focus choreography and small UI resets out of `App.vue`.
 * - Does not own modal business actions like file creation or date submission.
 */
export function useAppShellModals(options: UseAppShellModalsOptions) {
  const { statePort, actionPort, domPort } = options

  function closeWithFocusRestore(assign: () => void) {
    assign()
    void nextTick(() => {
      actionPort.restoreFocusAfterModalClose()
    })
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

  async function openQuickOpen(initialQuery = '') {
    actionPort.rememberFocusBeforeModalOpen()
    statePort.quickOpenVisible.value = true
    actionPort.resetQuickOpenState(initialQuery)
    if (!actionPort.hasAllFilesLoaded()) {
      await actionPort.ensureAllFilesLoaded()
    }
    await nextTick()
    domPort.focusQuickOpenInput()
  }

  function closeQuickOpen(restoreFocus = true) {
    statePort.quickOpenVisible.value = false
    actionPort.resetQuickOpenState('')
    if (!restoreFocus) return
    void nextTick(() => {
      actionPort.restoreFocusAfterModalClose()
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

  watch(statePort.quickOpenQuery, () => {
    statePort.quickOpenActiveIndex.value = 0
  })

  watch(statePort.quickOpenActiveIndex, () => {
    domPort.scrollQuickOpenActiveItemIntoView()
  })

  watch(statePort.quickOpenVisible, (visible) => {
    if (!visible) return
    domPort.scrollQuickOpenActiveItemIntoView()
  })

  watch(statePort.quickOpenItemCount, (count) => {
    if (count <= 0) {
      statePort.quickOpenActiveIndex.value = 0
      return
    }
    if (statePort.quickOpenActiveIndex.value >= count) {
      statePort.quickOpenActiveIndex.value = count - 1
    }
  })

  return {
    openAboutModal,
    closeAboutModal,
    openShortcutsModal,
    closeShortcutsModal,
    openDesignSystemDebugModal,
    closeDesignSystemDebugModal,
    openWorkspaceSetupWizard,
    closeWorkspaceSetupWizard,
    openQuickOpen,
    closeQuickOpen,
    openShortcutsFromOverflow,
    openAboutFromOverflow,
    openShortcutsFromPalette,
  }
}
