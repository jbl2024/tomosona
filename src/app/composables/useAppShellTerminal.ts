/** Owns terminal visibility, workspace gating and deferred panel focus. */
import { nextTick, ref, type Ref } from 'vue'

/** Workspace and panel actions required to open the integrated terminal. */
export type AppShellTerminalOptions = {
  hasWorkspace: Readonly<Ref<boolean>>
  notifyInfo: (message: string) => void
  focusPanel: () => void
}

/** Opens only inside a workspace and focuses the panel after its visible state renders. */
export function useAppShellTerminal(options: AppShellTerminalOptions) {
  const terminalVisible = ref(false)

  function openIntegratedTerminal() {
    if (!options.hasWorkspace.value) {
      options.notifyInfo('Open a workspace before starting the terminal.')
      return false
    }
    terminalVisible.value = true
    void nextTick(() => options.focusPanel())
    return true
  }

  function closeIntegratedTerminal() {
    terminalVisible.value = false
  }

  return { terminalVisible, openIntegratedTerminal, closeIntegratedTerminal }
}
