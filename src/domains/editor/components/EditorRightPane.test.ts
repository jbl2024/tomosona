import { createApp, h, nextTick } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import EditorRightPane from './EditorRightPane.vue'

function mountPane(overrides = {}) {
  const root = document.createElement('div')
  document.body.appendChild(root)
  const props = {
    width: 320,
    activeNotePath: '/wk/notes/a.md',
    activeNoteTitle: 'A',
    activeStateLabel: 'saved',
    activeNoteSourceToggleLabel: 'Edit raw text',
    canToggleFavorite: true,
    isFavorite: true,
    backlinkCount: 1,
    indexingState: 'indexed' as const,
    outline: [{ level: 2 as const, text: 'Roadmap' }],
    backlinks: ['/wk/notes/b.md'],
    backlinksLoading: false,
    backlinksError: '',
    metadataRows: [{ label: 'Path', value: 'notes/a.md' }],
    propertiesPreview: [{ key: 'tags', value: 'doc' }],
    propertyParseErrorCount: 0,
    toRelativePath: (path: string) => path.replace('/wk/', ''),
    onToggleFavorite: vi.fn(),
    onOpenNoteHistory: vi.fn(),
    onActiveNoteToggleSourceMode: vi.fn(),
    onOutlineClick: vi.fn(),
    onBacklinkOpen: vi.fn(),
    ...overrides
  }
  const app = createApp(() => h(EditorRightPane, props))
  app.mount(root)
  return { root, props, app }
}

describe('EditorRightPane', () => {
  afterEach(() => { document.body.innerHTML = '' })

  async function select(root: HTMLElement, label: string) {
    Array.from(root.querySelectorAll<HTMLButtonElement>('.section-title'))
      .find((button) => button.textContent === label)!.click()
    await nextTick()
  }

  it('keeps note actions available while switching tabs', async () => {
    const { root, props, app } = mountPane()
    expect(Array.from(root.querySelectorAll('.section-title'), el => el.textContent)).toEqual(['Outline', 'Links', 'Details'])
    expect(root.textContent).toContain('Roadmap')
    expect(root.textContent).not.toContain('notes/b.md')
    expect(root.querySelector('.right-pane')?.getAttribute('style')).toContain('width: 320px;')
    root.querySelector<HTMLButtonElement>('.outline-row')!.click()
    await select(root, 'Links')
    root.querySelector<HTMLButtonElement>('.backlink-row')!.click()
    await select(root, 'Details')
    expect(root.textContent).toContain('notes/a.md')
    expect(root.textContent).toContain('tags')
    root.querySelector<HTMLButtonElement>('.favorite-toggle-btn')!.click()
    root.querySelector<HTMLButtonElement>('.history-toggle-btn')!.click()
    root.querySelector<HTMLButtonElement>('.tertiary-note-btn')!.click()
    expect(props.onToggleFavorite).toHaveBeenCalledOnce()
    expect(props.onOpenNoteHistory).toHaveBeenCalledOnce()
    expect(props.onActiveNoteToggleSourceMode).toHaveBeenCalledOnce()
    expect(props.onOutlineClick).toHaveBeenCalledWith({ index: 0, heading: { level: 2, text: 'Roadmap' } })
    expect(props.onBacklinkOpen).toHaveBeenCalledWith('/wk/notes/b.md')
    app.unmount()
  })

  it('shows all rows without expansion and marks the active heading', async () => {
    const { root, app } = mountPane({
      outline: Array.from({ length: 5 }, (_, i) => ({ level: 1, text: `Heading ${i}`, current: i === 4 })),
      backlinks: Array.from({ length: 5 }, (_, i) => `/wk/${i}.md`),
      propertiesPreview: [{ key: 'one', value: '1' }, { key: 'two', value: '2' }, { key: 'three', value: '3' }]
    })
    expect(root.querySelector('[aria-current]')?.textContent).toBe('Heading 4')
    await select(root, 'Links')
    expect(root.textContent).toContain('4.md')
    await select(root, 'Details')
    expect(root.textContent).toContain('three')
    expect(root.textContent).toContain('Path')
    app.unmount()
  })

  it('offers dismissal but disables pinning when space is insufficient', () => {
    const onDismiss = vi.fn()
    const { root, app } = mountPane({ floating: true, canPin: false, onDismiss })
    expect(root.querySelector<HTMLButtonElement>('.pin-btn')?.disabled).toBe(true)
    root.querySelector<HTMLButtonElement>('[aria-label="Close panel"]')!.click()
    expect(onDismiss).toHaveBeenCalledOnce()
    app.unmount()
  })

  it('only shows the state badge when the note needs attention', async () => {
    const saved = mountPane({ pageProtected: true })
    await select(saved.root, 'Details')
    expect(saved.root.querySelector('.note-status')?.textContent).not.toContain('saved')
    expect(saved.root.querySelector('.note-status')?.textContent).toContain('Protected')
    saved.app.unmount()
    const editing = mountPane({ activeStateLabel: 'editing' })
    await select(editing.root, 'Details')
    expect(editing.root.querySelector('.note-status')?.textContent).toContain('editing')
    editing.app.unmount()
  })

  it('explains an empty outline and surfaces property errors', async () => {
    const { root, app } = mountPane({ outline: [], propertyParseErrorCount: 2 })
    expect(root.textContent).toContain('No headings in this note')
    await select(root, 'Details')
    expect(root.textContent).toContain('2 parse errors')
    expect(root.textContent).not.toContain('tags')
    app.unmount()
  })

  it('disables note actions when no note is active', () => {
    const { root, app } = mountPane({ activeNotePath: '', canToggleFavorite: false })
    for (const button of root.querySelectorAll<HTMLButtonElement>('.pane-toolbar-actions button')) {
      expect(button.disabled).toBe(true)
    }
    app.unmount()
  })

  it('shows backlink failures instead of an empty state', async () => {
    const { root, app } = mountPane({ backlinks: [], backlinksError: 'Could not load backlinks.' })
    await select(root, 'Links')
    expect(root.textContent).toContain('Could not load backlinks.')
    expect(root.textContent).not.toContain('No backlinks')
    app.unmount()
  })

  it('exposes protection actions appropriate to the page state', () => {
    const action = vi.fn()
    const plain = mountPane({ canProtectPage: true, pageProtected: false, onPageProtectionAction: action })
    const click = (root: HTMLElement, label: string) => {
      const button = Array.from(root.querySelectorAll('button')).find((item) => item.getAttribute('aria-label') === label)
      expect(button).toBeTruthy()
      expect(button!.classList.contains('utility-note-btn')).toBe(true)
      expect(button!.querySelector('svg')).toBeTruthy()
      button!.click()
    }
    click(plain.root, 'Protect with password')
    expect(action).toHaveBeenCalledWith('protect')
    plain.app.unmount()
    const protectedPage = mountPane({ canProtectPage: true, pageProtected: true, pageLocked: false, onPageProtectionAction: action })
    click(protectedPage.root, 'Remove protection')
    click(protectedPage.root, 'Change password')
    click(protectedPage.root, 'Lock page')
    expect(action.mock.calls.map(([value]) => value)).toEqual(['protect', 'unprotect', 'change', 'lock'])
    protectedPage.app.unmount()
  })
})
