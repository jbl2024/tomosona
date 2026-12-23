/** Routes shell result actions to navigation, favorites, clipboard and explorer owners. */
import type { Ref } from 'vue'
import { noteLinkToken } from '../lib/appShellDocuments'
import type { PaletteOpenTarget, PaletteResult, PaletteTabActionId, QuickOpenResult, QuickOpenTabMenu } from './useAppQuickOpen'

/** A context action on one document or directory breadcrumb. */
export type BreadcrumbAction = {
  kind: 'folder' | 'document'
  path: string
  action: 'reveal-in-explorer' | 'reveal-in-file-manager' | 'copy-link'
}

/** Existing shell workflows consumed by result routing; this module owns no domain state. */
export type AppShellResultActionOptions = {
  workingFolderPath: Readonly<Ref<string>>
  shortcutsFilterQuery: Ref<string>
  openNoteAtTarget: (path: string, target: PaletteOpenTarget) => Promise<void>
  openQuickResult: (result: QuickOpenResult) => Promise<void>
  runQuickOpenAction: (id: string) => void
  onSearchResultOpen: (hit: { path: string; snippet: string }) => Promise<void>
  openShortcutsModal: () => void
  createNoteFromPaletteTitle: (title: string) => Promise<boolean>
  closeQuickOpen: () => void
  closeQuickOpenTabMenu: () => void
  favorites: {
    isFavorite: (path: string) => boolean
    addFavorite: (path: string) => Promise<unknown>
    removeFavorite: (path: string) => Promise<unknown>
  }
  writeClipboardText: (text: string) => Promise<void>
  revealInFileManager: (path: string) => Promise<void>
  showExplorerForActiveFile: (options: { focusTree: boolean; path: string }) => Promise<void>
}

/**
 * Dispatches palette and breadcrumb events without changing their close/open policy.
 * Navigation and persistence remain in their injected owners; async operations retain
 * the shell's fire-and-forget behavior and command errors remain owned by the action runner.
 */
export function useAppShellResultActions(options: AppShellResultActionOptions) {
  /**
   * Dispatches a unified palette result to its execution path: notes honor the
   * keyboard open target (active pane tab, new tab, adjacent pane), daily rows
   * reuse the quick-open flow, commands run through the action runner, passages
   * reveal the matched snippet, and the create action seeds a new note titled
   * with the query.
   */
  function onQuickOpenSelectPaletteResult(result: PaletteResult, target: PaletteOpenTarget = 'active') {
    if (result.kind === 'note') {
      void options.openNoteAtTarget(result.path, target)
      return
    }
    if (result.kind === 'daily') {
      void options.openQuickResult({ kind: 'daily', date: result.date, path: result.path, label: result.date, exists: result.exists })
      return
    }
    if (result.kind === 'command') {
      options.runQuickOpenAction(result.actionId)
      return
    }
    if (result.kind === 'passage') {
      const match = result.matches[0]
      if (!match) return
      options.closeQuickOpen()
      void options.onSearchResultOpen({ path: result.path, snippet: match.snippet })
      return
    }
    if (result.kind === 'help') {
      const topicFilter = result.id === 'help-shortcuts'
        ? ''
        : ({
            'help-links': 'link',
            'help-backlinks': 'backlink',
            'help-daily-notes': 'daily',
            'help-search': 'search',
            'help-panes': 'pane'
          } as const)[result.id] ?? ''
      options.shortcutsFilterQuery.value = topicFilter
      void options.openShortcutsModal()
      return
    }
    if (result.kind === 'create') {
      void options.createNoteFromPaletteTitle(result.title)
    }
  }

  /** Copies the wikilink token for a note, resolved from the workspace root. */
  function copyNoteLinkToken(path: string) {
    void options.writeClipboardText(noteLinkToken(options.workingFolderPath.value, path))
  }

  /**
   * Runs a secondary action from a note result's Tab menu. Copy-link and the
   * favorite toggle keep the palette open for successive operations; opening
   * and reveal actions close it exactly like the primary Enter path.
   */
  function onQuickOpenRunTabMenuAction(menu: QuickOpenTabMenu, action: PaletteTabActionId) {
    if (action === 'copy-link') {
      copyNoteLinkToken(menu.path)
      options.closeQuickOpenTabMenu()
      return
    }
    if (action === 'toggle-favorite') {
      if (options.favorites.isFavorite(menu.path)) void options.favorites.removeFavorite(menu.path)
      else void options.favorites.addFavorite(menu.path)
      options.closeQuickOpenTabMenu()
      return
    }
    if (action === 'open-new-tab') {
      void options.openNoteAtTarget(menu.path, 'new-tab')
      return
    }
    if (action === 'open-adjacent') {
      void options.openNoteAtTarget(menu.path, 'adjacent')
      return
    }
    void options.revealInFileManager(menu.path)
    options.closeQuickOpen()
  }

  /**
   * Routes a breadcrumb segment action to the shell ports.
   *
   * Neither reveal path opens the document, so the active document never changes.
   * `reveal-in-explorer` expands the tree to the segment; `reveal-in-file-manager`
   * hands the path to the OS, matching the explorer's own context menu entry.
   */
  function onBreadcrumbAction(payload: BreadcrumbAction) {
    if (payload.action === 'copy-link') {
      copyNoteLinkToken(payload.path)
      return
    }
    if (payload.action === 'reveal-in-file-manager') {
      void options.revealInFileManager(payload.path)
      return
    }
    void options.showExplorerForActiveFile({ focusTree: true, path: payload.path })
  }

  return { onQuickOpenSelectPaletteResult, onQuickOpenRunTabMenuAction, copyNoteLinkToken, onBreadcrumbAction }
}
