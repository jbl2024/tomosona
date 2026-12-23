import { ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { useAppShellResultActions, type AppShellResultActionOptions } from './useAppShellResultActions'
import type { PaletteOpenTarget, QuickOpenTabMenu } from './useAppQuickOpen'

function harness() {
  const options = {
    workingFolderPath: ref('/vault'),
    shortcutsFilterQuery: ref('previous'),
    openNoteAtTarget: vi.fn(async () => {}),
    openQuickResult: vi.fn(async () => {}),
    runQuickOpenAction: vi.fn(),
    onSearchResultOpen: vi.fn(async () => {}),
    openShortcutsModal: vi.fn(),
    createNoteFromPaletteTitle: vi.fn(async () => true),
    closeQuickOpen: vi.fn(),
    closeQuickOpenTabMenu: vi.fn(),
    favorites: {
      isFavorite: vi.fn(() => false),
      addFavorite: vi.fn(async () => {}),
      removeFavorite: vi.fn(async () => {})
    },
    writeClipboardText: vi.fn(async () => {}),
    revealInFileManager: vi.fn(async () => {}),
    showExplorerForActiveFile: vi.fn(async () => {})
  } satisfies AppShellResultActionOptions
  return { ...useAppShellResultActions(options), options }
}

const menu: QuickOpenTabMenu = { path: '/vault/notes/Note.md', title: 'Note', itemIndex: 0 }

describe('useAppShellResultActions', () => {
  it.each<PaletteOpenTarget>(['active', 'new-tab', 'adjacent'])('preserves the %s target for note results', (target) => {
    const h = harness()
    h.onQuickOpenSelectPaletteResult({ kind: 'note', path: menu.path, title: menu.title, folder: 'notes', matchKind: 'exact' }, target)
    expect(h.options.openNoteAtTarget).toHaveBeenCalledWith(menu.path, target)
    expect(h.options.closeQuickOpen).not.toHaveBeenCalled()
  })

  it('uses the active target by default and delegates daily, command and create results', () => {
    const h = harness()
    h.onQuickOpenSelectPaletteResult({ kind: 'note', path: menu.path, title: menu.title, folder: '', matchKind: 'prefix' })
    expect(h.options.openNoteAtTarget).toHaveBeenCalledWith(menu.path, 'active')
    h.onQuickOpenSelectPaletteResult({ kind: 'daily', date: '2026-12-06', path: '/vault/daily.md', exists: false })
    expect(h.options.openQuickResult).toHaveBeenCalledWith({ kind: 'daily', date: '2026-12-06', path: '/vault/daily.md', label: '2026-12-06', exists: false })
    h.onQuickOpenSelectPaletteResult({ kind: 'command', actionId: 'save', label: 'Save', matchKind: 'exact' })
    expect(h.options.runQuickOpenAction).toHaveBeenCalledWith('save')
    h.onQuickOpenSelectPaletteResult({ kind: 'create', title: 'New idea' })
    expect(h.options.createNoteFromPaletteTitle).toHaveBeenCalledWith('New idea')
  })

  it('ignores a passage without matches and closes the palette before revealing the first match', () => {
    const h = harness()
    h.onQuickOpenSelectPaletteResult({ kind: 'passage', path: menu.path, title: menu.title, folder: '', matches: [] })
    expect(h.options.onSearchResultOpen).not.toHaveBeenCalled()
    expect(h.options.closeQuickOpen).not.toHaveBeenCalled()
    h.onQuickOpenSelectPaletteResult({ kind: 'passage', path: menu.path, title: menu.title, folder: '', matches: [{ snippet: 'first' }, { snippet: 'second' }] })
    expect(h.options.onSearchResultOpen).toHaveBeenCalledWith({ path: menu.path, snippet: 'first' })
    expect(h.options.closeQuickOpen.mock.invocationCallOrder[0]).toBeLessThan(h.options.onSearchResultOpen.mock.invocationCallOrder[0]!)
  })

  it.each([
    ['help-shortcuts', ''], ['help-links', 'link'], ['help-backlinks', 'backlink'],
    ['help-daily-notes', 'daily'], ['help-search', 'search'], ['help-panes', 'pane'], ['unknown', '']
  ])('assigns the help filter for %s before invoking the existing modal workflow', (id, filter) => {
    const h = harness()
    h.options.openShortcutsModal.mockImplementation(() => {
      expect(h.options.shortcutsFilterQuery.value).toBe(filter)
    })
    h.onQuickOpenSelectPaletteResult({ kind: 'help', id, label: id, description: '' })
    expect(h.options.openShortcutsModal).toHaveBeenCalledOnce()
  })

  it('copies a workspace-relative link and closes only the secondary menu', () => {
    const h = harness()
    h.onQuickOpenRunTabMenuAction(menu, 'copy-link')
    expect(h.options.writeClipboardText).toHaveBeenCalledWith('[[notes/Note|Note]]')
    expect(h.options.closeQuickOpenTabMenu).toHaveBeenCalledOnce()
    expect(h.options.closeQuickOpen).not.toHaveBeenCalled()
    h.options.workingFolderPath.value = '/other'
    h.copyNoteLinkToken(menu.path)
    expect(h.options.writeClipboardText).toHaveBeenLastCalledWith('[[Note]]')
  })

  it.each([false, true])('toggles favorite membership (already favorite: %s) without closing the palette', (favorite) => {
    const h = harness()
    h.options.favorites.isFavorite.mockReturnValue(favorite)
    h.onQuickOpenRunTabMenuAction(menu, 'toggle-favorite')
    expect(favorite ? h.options.favorites.removeFavorite : h.options.favorites.addFavorite).toHaveBeenCalledWith(menu.path)
    expect(favorite ? h.options.favorites.addFavorite : h.options.favorites.removeFavorite).not.toHaveBeenCalled()
    expect(h.options.closeQuickOpenTabMenu).toHaveBeenCalledOnce()
    expect(h.options.closeQuickOpen).not.toHaveBeenCalled()
  })

  it.each([['open-new-tab', 'new-tab'], ['open-adjacent', 'adjacent']] as const)('delegates %s to the note-open workflow', (action, target) => {
    const h = harness()
    h.onQuickOpenRunTabMenuAction(menu, action)
    expect(h.options.openNoteAtTarget).toHaveBeenCalledWith(menu.path, target)
    expect(h.options.closeQuickOpen).not.toHaveBeenCalled()
  })

  it('reveals a secondary result in the file manager and closes the palette', () => {
    const h = harness()
    h.onQuickOpenRunTabMenuAction(menu, 'reveal-location')
    expect(h.options.revealInFileManager).toHaveBeenCalledWith(menu.path)
    expect(h.options.closeQuickOpen).toHaveBeenCalledOnce()
  })

  it.each(['copy-link', 'reveal-in-explorer', 'reveal-in-file-manager'] as const)('routes breadcrumb %s without opening a document or closing the palette', (action) => {
    const h = harness()
    h.onBreadcrumbAction({ kind: 'document', path: menu.path, action })
    expect(h.options.openNoteAtTarget).not.toHaveBeenCalled()
    expect(h.options.closeQuickOpen).not.toHaveBeenCalled()
    expect(h.options.closeQuickOpenTabMenu).not.toHaveBeenCalled()
    if (action === 'copy-link') expect(h.options.writeClipboardText).toHaveBeenCalledWith('[[notes/Note|Note]]')
    else if (action === 'reveal-in-file-manager') expect(h.options.revealInFileManager).toHaveBeenCalledWith(menu.path)
    else expect(h.options.showExplorerForActiveFile).toHaveBeenCalledWith({ focusTree: true, path: menu.path })
  })
})
