import { nextTick, type Ref } from 'vue'
import type {
  PaletteAction,
  PaletteOpenTarget,
  PaletteResult,
  PaletteTabActionId,
  QuickOpenActionGroup,
  QuickOpenBrowseItem,
  QuickOpenResult,
  QuickOpenTabMenu,
  QuickOpenTabMenuItem
} from './useAppQuickOpen'

/**
 * Module: useAppShellModalInteractions
 *
 * Purpose:
 * - Own the small interaction handlers for quick-open commands and keyboard input.
 *
 * Boundary:
 * - Keeps input keydown handling and palette selection flows out of `App.vue`.
 * - Leaves visibility and form state with their dedicated modal controllers.
 */

/** Groups the quick-open state used by modal interaction handlers. */
export type AppShellQuickOpenInteractionPort = {
  quickOpenVisible: Ref<boolean>
  quickOpenIsActionMode: Readonly<Ref<boolean>>
  quickOpenHasTextQuery: Readonly<Ref<boolean>>
  quickOpenActiveIndex: Ref<number>
  quickOpenActionGroups: Readonly<Ref<QuickOpenActionGroup[]>>
  quickOpenResults: Readonly<Ref<QuickOpenResult[]>>
  quickOpenPaletteResults: Readonly<Ref<PaletteResult[]>>
  quickOpenBrowseItems: Readonly<Ref<QuickOpenBrowseItem[]>>
  paletteActions: Readonly<Ref<PaletteAction[]>>
  moveQuickOpenSelection: (delta: number) => void
  openQuickResult: (result: QuickOpenResult) => boolean | void | Promise<boolean | void>
  selectPaletteResult: (result: PaletteResult, target?: PaletteOpenTarget) => void
  openQuickResultAtTarget: (path: string, target: PaletteOpenTarget) => boolean | void | Promise<boolean | void>
  quickOpenTabMenu: Ref<QuickOpenTabMenu | null>
  quickOpenTabMenuItems: Readonly<Ref<QuickOpenTabMenuItem[]>>
  openQuickOpenTabMenu: (path: string, title: string) => void
  closeQuickOpenTabMenu: () => void
  moveQuickOpenTabMenuSelection: (delta: number) => void
  setQuickOpenTabMenuItemIndex: (index: number) => void
  runQuickOpenTabMenuAction: (menu: QuickOpenTabMenu, action: PaletteTabActionId) => void
  /** Records an executed command for browse personalization. */
  recordQuickOpenCommandUsage: (id: string) => void
}

/** Declares the dependencies required by the shell modal interaction helpers. */
export type UseAppShellModalInteractionsOptions = {
  quickOpenPort: AppShellQuickOpenInteractionPort
  closeQuickOpen: (restoreFocus?: boolean) => void
  focusEditor: () => void
  setErrorMessage: (message: string) => void
  canRestoreEditorFocusAfterAction: () => boolean
}

/**
 * Owns quick-open keyboard and command execution so `App.vue` stays focused
 * on wiring and rendering.
 */
export function useAppShellModalInteractions(options: UseAppShellModalInteractionsOptions) {
  function pickVisibleItem<T>(items: readonly T[], index: number) {
    if (!items.length) return undefined
    return items[index] ?? items[0]
  }

  function runQuickOpenAction(id: string) {
    const action = options.quickOpenPort.paletteActions.value.find((item) => item.id === id)
    if (!action) return
    // Unavailable commands stay visible with a reason but are never executed.
    if (action.isEnabled && !action.isEnabled()) return
    const closesBeforeRun = Boolean(action.closeBeforeRun)
    if (closesBeforeRun && options.quickOpenPort.quickOpenVisible.value) {
      options.closeQuickOpen(false)
    }
    options.quickOpenPort.recordQuickOpenCommandUsage(id)
    void (async () => {
      try {
        const shouldClose = await action.run()
        if (!closesBeforeRun && shouldClose) {
          options.closeQuickOpen()
        }
        if (!shouldClose) return
        nextTick(() => {
          if (options.canRestoreEditorFocusAfterAction()) {
            options.focusEditor()
          }
        })
      } catch (err) {
        options.setErrorMessage(err instanceof Error ? err.message : 'Command failed.')
        if (!closesBeforeRun) {
          options.closeQuickOpen()
        }
      }
    })()
  }

  function onQuickOpenEnter(target: PaletteOpenTarget = 'active') {
    if (options.quickOpenPort.quickOpenIsActionMode.value) {
      const visibleActionItems = options.quickOpenPort.quickOpenActionGroups.value.flatMap((group) => group.items)
      const action = pickVisibleItem(visibleActionItems, options.quickOpenPort.quickOpenActiveIndex.value)
      if (action) {
        runQuickOpenAction(action.id)
      }
      return
    }

    if (options.quickOpenPort.quickOpenHasTextQuery.value) {
      const result = options.quickOpenPort.quickOpenPaletteResults.value[options.quickOpenPort.quickOpenActiveIndex.value]
      if (result) {
        options.quickOpenPort.selectPaletteResult(result, target)
        return
      }
      const item = options.quickOpenPort.quickOpenResults.value[options.quickOpenPort.quickOpenActiveIndex.value]
      if (item) {
        void options.quickOpenPort.openQuickResult(item)
      }
      return
    }

    const browseItem = options.quickOpenPort.quickOpenBrowseItems.value[options.quickOpenPort.quickOpenActiveIndex.value]
    if (!browseItem) return
    if (browseItem.kind === 'action') {
      runQuickOpenAction(browseItem.id)
      return
    }
    void options.quickOpenPort.openQuickResultAtTarget(browseItem.path, target)
  }

  /**
   * Opens the secondary-actions menu for the active note row. Other result
   * kinds (commands, passages, create, daily), action mode, and the browse
   * state stay Enter-only, so the primary open path is unchanged.
   */
  function openTabMenuForActiveResult() {
    if (options.quickOpenPort.quickOpenIsActionMode.value) return
    if (!options.quickOpenPort.quickOpenHasTextQuery.value) return
    const result = options.quickOpenPort.quickOpenPaletteResults.value[options.quickOpenPort.quickOpenActiveIndex.value]
    if (result?.kind === 'note') {
      options.quickOpenPort.openQuickOpenTabMenu(result.path, result.title)
    }
  }

  /** Runs the menu item under the cursor, if any. */
  function runActiveTabMenuItem() {
    const menu = options.quickOpenPort.quickOpenTabMenu.value
    if (!menu) return
    const item = options.quickOpenPort.quickOpenTabMenuItems.value[menu.itemIndex]
    if (item) options.quickOpenPort.runQuickOpenTabMenuAction(menu, item.id)
  }

  function onQuickOpenInputKeydown(event: KeyboardEvent) {
    if (options.quickOpenPort.quickOpenTabMenu.value) {
      if (event.key === 'ArrowDown') {
        event.preventDefault()
        event.stopPropagation()
        options.quickOpenPort.moveQuickOpenTabMenuSelection(1)
        return
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault()
        event.stopPropagation()
        options.quickOpenPort.moveQuickOpenTabMenuSelection(-1)
        return
      }
      if (event.key === 'Enter') {
        event.preventDefault()
        event.stopPropagation()
        runActiveTabMenuItem()
        return
      }
      if (event.key === 'Tab' || event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        options.quickOpenPort.closeQuickOpenTabMenu()
        return
      }
    }
    if (event.key === 'Tab') {
      event.preventDefault()
      event.stopPropagation()
      openTabMenuForActiveResult()
      return
    }
    if (event.metaKey && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      event.stopPropagation()
      return
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      event.stopPropagation()
      options.quickOpenPort.moveQuickOpenSelection(1)
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      event.stopPropagation()
      options.quickOpenPort.moveQuickOpenSelection(-1)
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      event.stopPropagation()
      const target: PaletteOpenTarget = (event.metaKey || event.ctrlKey) ? 'new-tab' : event.altKey ? 'adjacent' : 'active'
      onQuickOpenEnter(target)
    }
  }

  return {
    runQuickOpenAction,
    onQuickOpenEnter,
    onQuickOpenInputKeydown,

  }
}
