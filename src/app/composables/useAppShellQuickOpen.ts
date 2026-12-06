/** Owns palette visibility, input state and open/close/focus choreography. */
import { nextTick, ref, watch } from 'vue'

/** Shell services called only when palette state changes or the user opens it. */
export type AppShellQuickOpenOptions = {
  rememberFocusBeforeModalOpen: () => void
  restoreFocusAfterModalClose: () => void
  resetQuickOpenState: (query: string) => void
  ensureAllFilesLoaded: () => Promise<void>
  hasAllFilesLoaded: () => boolean
  focusQuickOpenInput: () => void
  scrollQuickOpenActiveItemIntoView: () => void
}

/** Creates palette state shared with result derivation; open errors retain the visible form. */
export function useAppShellQuickOpen(options: AppShellQuickOpenOptions) {
  const statePort = { quickOpenVisible: ref(false), quickOpenQuery: ref(''), quickOpenActiveIndex: ref(0) }
  async function openQuickOpen(initialQuery = '') {
    options.rememberFocusBeforeModalOpen()
    statePort.quickOpenVisible.value = true
    options.resetQuickOpenState(initialQuery)
    if (!options.hasAllFilesLoaded()) {
      await options.ensureAllFilesLoaded()
    }
    await nextTick()
    options.focusQuickOpenInput()
  }

  function closeQuickOpen(restoreFocus = true) {
    statePort.quickOpenVisible.value = false
    options.resetQuickOpenState('')
    if (!restoreFocus) return
    void nextTick(() => {
      options.restoreFocusAfterModalClose()
    })
  }

  watch(statePort.quickOpenQuery, () => {
    statePort.quickOpenActiveIndex.value = 0
  })

  watch(statePort.quickOpenActiveIndex, () => {
    options.scrollQuickOpenActiveItemIntoView()
  })

  watch(statePort.quickOpenVisible, (visible) => {
    if (!visible) return
    options.scrollQuickOpenActiveItemIntoView()
  })

  return { ...statePort, openQuickOpen, closeQuickOpen }
}
