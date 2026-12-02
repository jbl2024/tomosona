import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import { Editor } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import { EditorFindExtension, setEditorFindSearch } from '../lib/tiptap/extensions/EditorFind'
import { useEditorFindToolbar } from './useEditorFindToolbar'

const editors: Editor[] = []
afterEach(() => editors.splice(0).forEach((editor) => editor.destroy()))

function createHarness() {
  const editor = new Editor({ extensions: [StarterKit, EditorFindExtension], content: '<p>alpha beta alpha</p>' })
  editors.push(editor)
  const holder = document.createElement('div')
  holder.scrollTop = 800
  holder.scrollLeft = 20
  const scroll = vi.spyOn(holder, 'scrollTo')
  const coords = vi.spyOn(editor.view, 'coordsAtPos').mockReturnValue({ top: -600, bottom: -580, left: 0, right: 20 })
  const toolbar = useEditorFindToolbar({ holder: ref(holder), getEditor: () => editor })
  const input = document.createElement('input')
  toolbar.inputEl.value = input
  const focus = vi.spyOn(input, 'focus')
  return { editor, holder, scroll, coords, toolbar, focus, input }
}

describe('useEditorFindToolbar scroll behavior', () => {
  it.each(['empty', 'existing', 'selection'] as const)('preserves reading position on opening and reopening with %s search', async (mode) => {
    const { editor, holder, scroll, coords, toolbar, focus } = createHarness()
    if (mode === 'existing') setEditorFindSearch(editor, { query: 'alpha' })
    if (mode === 'selection') editor.commands.setTextSelection({ from: 1, to: 6 })
    coords.mockClear()
    toolbar.openToolbar()
    await nextTick()
    toolbar.openToolbar()
    await nextTick()
    expect(toolbar.open.value).toBe(true)
    expect(toolbar.query.value).toBe(mode === 'empty' ? '' : 'alpha')
    expect(toolbar.matchCount.value).toBe(mode === 'empty' ? 0 : 2)
    expect(scroll).not.toHaveBeenCalled()
    expect(coords).not.toHaveBeenCalled()
    expect(holder.scrollTop).toBe(800)
    expect(holder.scrollLeft).toBe(20)
    expect(focus).toHaveBeenLastCalledWith({ preventScroll: true })
  })

  it('restores scroll when browser focus and input selection move the holder', async () => {
    const { toolbar, input, holder, focus } = createHarness()
    input.value = 'alpha'
    focus.mockImplementation(() => { holder.scrollTop = 0 })
    const select = vi.spyOn(input, 'select')
    const setRange = vi.spyOn(input, 'setSelectionRange').mockImplementation(() => {
      holder.scrollTop = 30
      holder.scrollLeft = 0
    })
    toolbar.openToolbar()
    await nextTick()
    expect(setRange).toHaveBeenCalledWith(0, 5)
    expect(select).not.toHaveBeenCalled()
    expect(holder.scrollTop).toBe(800)
    expect(holder.scrollLeft).toBe(20)
  })

  it('does not steal focus or restore stale scroll after closing before render', async () => {
    const { toolbar, holder, focus } = createHarness()
    toolbar.openToolbar()
    toolbar.closeToolbar()
    holder.scrollTop = 400
    await nextTick()
    expect(focus).not.toHaveBeenCalled()
    expect(holder.scrollTop).toBe(400)
  })

  it('still reveals matches when typing a query or navigating results', () => {
    const { toolbar, scroll } = createHarness()
    toolbar.openToolbar()
    toolbar.onQueryInput('alpha')
    expect(scroll).toHaveBeenCalledTimes(1)
    toolbar.nextMatch()
    expect(toolbar.activeMatch.value).toBe(2)
    expect(scroll).toHaveBeenCalledTimes(2)
    toolbar.prevMatch()
    expect(toolbar.activeMatch.value).toBe(1)
    expect(scroll).toHaveBeenCalledTimes(3)
    expect(toolbar.open.value).toBe(true)
  })
})
