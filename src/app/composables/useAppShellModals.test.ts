import { nextTick } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { useAppShellModals } from './useAppShellModals'

function harness() {
  const actionPort = { rememberFocusBeforeModalOpen: vi.fn(), restoreFocusAfterModalClose: vi.fn(), closeOverflowMenu: vi.fn() }
  const domPort = { focusShortcutsFilterInput: vi.fn() }
  return { ...useAppShellModals({ actionPort, domPort }), actionPort, domPort }
}

describe('useAppShellModals', () => {
  it('opens settings from overflow and restores focus only after closing renders', async () => {
    const h = harness()
    expect(h.openSettings()).toBe(true)
    expect(h.actionPort.closeOverflowMenu).toHaveBeenCalledOnce()
    expect(h.actionPort.rememberFocusBeforeModalOpen).toHaveBeenCalledOnce()
    expect(h.settingsModalVisible.value).toBe(true)
    h.closeSettings()
    expect(h.settingsModalVisible.value).toBe(false)
    expect(h.actionPort.restoreFocusAfterModalClose).not.toHaveBeenCalled()
    await nextTick()
    expect(h.actionPort.restoreFocusAfterModalClose).toHaveBeenCalledOnce()
  })

  it('resets shortcuts filtering on reopening and focuses the filter after rendering', async () => {
    const h = harness()
    h.shortcutsFilterQuery.value = 'old'
    h.openShortcutsFromOverflow()
    expect(h.shortcutsFilterQuery.value).toBe('')
    expect(h.shortcutsModalVisible.value).toBe(true)
    await nextTick()
    expect(h.domPort.focusShortcutsFilterInput).toHaveBeenCalledOnce()
    h.closeShortcutsModal()
    await nextTick()
    expect(h.shortcutsModalVisible.value).toBe(false)
    expect(h.actionPort.restoreFocusAfterModalClose).toHaveBeenCalledOnce()
  })

  it('owns wizard visibility and clears busy state on open and cancel', async () => {
    const h = harness()
    h.workspaceSetupWizardBusy.value = true
    await h.openWorkspaceSetupWizard()
    expect(h.workspaceSetupWizardVisible.value).toBe(true)
    expect(h.workspaceSetupWizardBusy.value).toBe(false)
    h.workspaceSetupWizardBusy.value = true
    h.closeWorkspaceSetupWizard()
    await nextTick()
    expect(h.workspaceSetupWizardVisible.value).toBe(false)
    expect(h.workspaceSetupWizardBusy.value).toBe(false)
  })

  it('keeps state independent between shells and retains about/debug open-close flows', async () => {
    const h = harness()
    const other = harness()
    h.openAboutFromOverflow()
    h.openDesignSystemDebugModal()
    expect(h.aboutModalVisible.value).toBe(true)
    expect(h.designSystemDebugVisible.value).toBe(true)
    expect(other.aboutModalVisible.value).toBe(false)
    expect(other.designSystemDebugVisible.value).toBe(false)
    h.closeAboutModal()
    h.closeDesignSystemDebugModal()
    await nextTick()
    expect(h.aboutModalVisible.value).toBe(false)
    expect(h.designSystemDebugVisible.value).toBe(false)
  })
})
