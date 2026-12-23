import { nextTick, onBeforeUnmount, onMounted, watch, type Ref } from 'vue'
import type { DocumentSession } from './useDocumentEditorSessions'
import { captureScrollAnchor, restoreScrollWithAnchor } from '../lib/scrollAnchor'

/**
 * Runtime dependencies used by {@link useEditorPathWatchers}.
 */
export type UseEditorPathWatchersOptions = {
  path: Ref<string>
  openPaths: Ref<string[]>
  holder: Ref<HTMLElement | null>
  currentPath: Ref<string>
  nextRequestId: () => number
  ensureSession: (path: string) => DocumentSession
  setActiveSession: (path: string) => void
  loadCurrentFile: (path: string, options?: { forceReload?: boolean; requestId?: number }) => Promise<void>
  captureCaret: (path: string) => void
  /**
   * Optional hook to focus an already-loaded session's editor after a tab
   * switch, so the caret is visible immediately instead of after a refocus.
   */
  focusLoadedSession?: (path: string) => void
  getSession: (path: string) => DocumentSession | null
  getActivePath: () => string
  setActivePath: (path: string) => void
  clearActiveEditor: () => void
  listPaths: () => string[]
  closePath: (path: string) => void
  resetPropertySchemaState: () => void
  emitEmptyProperties: () => void
  closeSlashMenu: () => void
  closeAtMenu?: () => void
  closeWikilinkMenu: () => void
  closeBlockMenu: () => void
  hideTableToolbarAnchor: () => void
  emitEmptyOutline: () => void
  onMountInit: () => Promise<void>
  onUnmountCleanup: () => Promise<void>
}

/**
 * useEditorPathWatchers
 *
 * Purpose:
 * - Own path/open-path watch flows and component mount/unmount orchestration.
 *
 * Responsibilities:
 * - Handle path switching, stale-load token progression, and empty-path UI reset.
 * - Close orphan sessions not present in open paths.
 * - Run host-provided mount/unmount lifecycle hooks.
 */
export function useEditorPathWatchers(options: UseEditorPathWatchersOptions) {
  watch(
    () => options.path.value,
    async (next, prev) => {
      if (prev && options.holder.value) {
        // Capture from editor state, not DOM focus: a tab click moves focus to
        // the tab strip, and skipping the capture then would lose the selection.
        options.captureCaret(prev)
        const prevSession = options.getSession(prev)
        if (prevSession) {
          prevSession.scrollTop = options.holder.value.scrollTop
          prevSession.scrollAnchor = captureScrollAnchor(prevSession.editor, options.holder.value)
        }
      }

      const nextPath = next?.trim()
      if (!nextPath) {
        options.nextRequestId()
        const activePath = options.getActivePath()
        if (activePath) {
          options.captureCaret(activePath)
          if (options.holder.value) {
            const activeSession = options.getSession(activePath)
            if (activeSession) {
              activeSession.scrollTop = options.holder.value.scrollTop
              activeSession.scrollAnchor = captureScrollAnchor(activeSession.editor, options.holder.value)
            }
          }
        }
        options.setActivePath('')
        options.clearActiveEditor()
        options.resetPropertySchemaState()
        options.emitEmptyProperties()
        options.closeSlashMenu()
        options.closeAtMenu?.()
        options.closeWikilinkMenu()
        options.closeBlockMenu()
        options.hideTableToolbarAnchor()
        options.emitEmptyOutline()
        return
      }

      const requestId = options.nextRequestId()
      options.ensureSession(nextPath)
      options.setActiveSession(nextPath)

      const nextSession = options.getSession(nextPath)
      // Let the v-show flip apply, then restore the view in the same microtask
      // chain (still before paint): post-flip so the browser does not clamp the
      // offset against the outgoing pane's height, pre-paint so the first frame
      // already shows the right position. Order matters: selection and focus
      // first, scroll last, so any focus-induced scroll cannot win. The anchor
      // keeps the exact visual position even if lazy content changed height
      // while the tab was hidden.
      await nextTick()
      if (nextSession?.isLoaded) {
        options.focusLoadedSession?.(nextPath)
      }
      // Restore for fresh sessions too, not only loaded ones: the holder is
      // shared across tabs, so a newly opened file would otherwise inherit the
      // outgoing file's scroll offset (e.g. its bottom) until the async load
      // finishes. A fresh session starts at scrollTop 0; a pane-move handoff is
      // applied inside loadCurrentFile, whose end-of-load restore then wins.
      if (nextSession && options.holder.value && typeof nextSession.scrollTop === 'number') {
        restoreScrollWithAnchor(nextSession.editor, options.holder.value, nextSession.scrollAnchor ?? null, nextSession.scrollTop)
      }
      await options.loadCurrentFile(nextPath, { requestId })
    }
  )

  watch(
    () => options.openPaths.value,
    (nextOpenPaths) => {
      const keep = new Set(nextOpenPaths.map((path) => path.trim()).filter(Boolean))
      const activePath = options.getActivePath() || options.currentPath.value
      for (const sessionPath of options.listPaths()) {
        if (sessionPath === activePath) continue
        if (!keep.has(sessionPath)) {
          options.closePath(sessionPath)
        }
      }
    },
    { deep: true }
  )

  onMounted(async () => {
    await options.onMountInit()
  })

  onBeforeUnmount(async () => {
    await options.onUnmountCleanup()
  })
}
