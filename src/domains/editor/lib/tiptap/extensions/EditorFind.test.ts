import { afterEach, describe, expect, it, vi } from 'vitest'
import { Editor } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import {
  EditorFindExtension,
  getEditorFindState,
  setEditorFindSearch,
  stepEditorFindMatch
} from './EditorFind'

const editors: Editor[] = []

function createEditor(content: string) {
  const editor = new Editor({
    element: document.createElement('div'),
    extensions: [
      StarterKit,
      EditorFindExtension
    ],
    content: `<p>${content}</p>`
  })
  editors.push(editor)
  return editor
}

afterEach(() => {
  editors.splice(0).forEach((editor) => editor.destroy())
})

describe('EditorFindExtension', () => {
  it('reuses unchanged paragraphs, shifts matches, and invalidates search options', () => {
    const editor = createEditor('Alpha alpha</p><p>alpha alphabet')
    setEditorFindSearch(editor, { query: 'alpha' })
    const unchanged = editor.state.doc.child(1)
    const walk = vi.spyOn(unchanged, 'descendants')
    editor.view.dispatch(editor.state.tr.insertText('prefix ', 1))
    expect(walk).not.toHaveBeenCalled()
    expect(getEditorFindState(editor).matches).toHaveLength(4)
    expect(getEditorFindState(editor).matches.map(({ from, to }) => editor.state.doc.textBetween(from, to))).toEqual(['Alpha', 'alpha', 'alpha', 'alpha'])
    setEditorFindSearch(editor, { wholeWord: true, caseSensitive: true })
    expect(walk).toHaveBeenCalled()
    expect(getEditorFindState(editor).matches).toHaveLength(2)
    editor.view.dispatch(editor.state.tr.delete(0, editor.state.doc.firstChild!.nodeSize))
    expect(getEditorFindState(editor).matches).toEqual([{ from: 1, to: 6 }])
    editor.commands.undo()
    expect(getEditorFindState(editor).matches).toHaveLength(2)
    setEditorFindSearch(editor, { query: 'prefix' })
    // Undo restores the original content, including removal of the prefix.
    expect(getEditorFindState(editor).matches).toHaveLength(0)
  })

  it('skips the document walk when typing with search active in a large note', () => {
    const editor = createEditor(Array(1000).fill('alpha').join('</p><p>'))
    setEditorFindSearch(editor, { query: 'alpha' })
    const tr = editor.state.tr.insertText('prefix ', 1)
    const walk = vi.spyOn(tr.doc, 'descendants')
    try {
      editor.view.dispatch(tr)
      expect(walk).not.toHaveBeenCalled()
      const { matches, decorations } = getEditorFindState(editor)
      expect(matches).toHaveLength(1000)
      expect(matches[0]).toEqual({ from: 8, to: 13 })
      expect(decorations.find().map(({ from, to }) => ({ from, to }))).toEqual(matches)
    } finally {
      walk.mockRestore()
    }
  })

  it('agrees with a fresh search after local edits, match count changes and a split', () => {
    const editor = createEditor('alpha')
    editor.commands.setContent('<p>alpha</p><blockquote><p>alpha beta</p></blockquote><p>alpha</p>')
    setEditorFindSearch(editor, { query: 'alpha', wholeWord: true })
    stepEditorFindMatch(editor, 1)

    function checkAgainstFullSearch() {
      const current = getEditorFindState(editor)
      setEditorFindSearch(editor, { query: 'alpha' })
      const fresh = getEditorFindState(editor)
      expect(current.matches).toEqual(fresh.matches)
      expect(current.decorations.find()).toEqual(fresh.decorations.find())
    }

    const middle = getEditorFindState(editor).matches[1]
    editor.view.dispatch(editor.state.tr.insertText('beta alpha', middle.from, middle.to + 5))
    checkAgainstFullSearch()
    editor.view.dispatch(editor.state.tr.insertText('x', 1))
    checkAgainstFullSearch()
    editor.view.dispatch(editor.state.tr.delete(1, 2))
    checkAgainstFullSearch()
    editor.view.dispatch(editor.state.tr.split(3))
    checkAgainstFullSearch()
    editor.commands.setContent('<p>alpha</p>')
    editor.view.dispatch(editor.state.tr.delete(1, 6))
    expect(getEditorFindState(editor).activeIndex).toBe(-1)
    checkAgainstFullSearch()
    editor.view.dispatch(editor.state.tr.insertText('alpha', 1))
    expect(getEditorFindState(editor).activeIndex).toBe(0)
    checkAgainstFullSearch()
  })

  it('finds matches and respects case sensitivity and whole-word mode', () => {
    const editor = createEditor('Alpha alpha ALPHA alphabet')

    setEditorFindSearch(editor, { query: 'alpha' })
    expect(getEditorFindState(editor).matches).toHaveLength(4)

    setEditorFindSearch(editor, { query: 'alpha', wholeWord: true })
    expect(getEditorFindState(editor).matches).toHaveLength(3)

    setEditorFindSearch(editor, { query: 'alpha', wholeWord: true, caseSensitive: true })
    expect(getEditorFindState(editor).matches).toHaveLength(1)
    expect(getEditorFindState(editor).activeIndex).toBe(0)
  })

  it('cycles through matches in both directions', () => {
    const editor = createEditor('alpha beta alpha gamma alpha')

    setEditorFindSearch(editor, { query: 'alpha', wholeWord: true })
    expect(getEditorFindState(editor).activeIndex).toBe(0)

    stepEditorFindMatch(editor, 1)
    expect(getEditorFindState(editor).activeIndex).toBe(1)

    stepEditorFindMatch(editor, 1)
    expect(getEditorFindState(editor).activeIndex).toBe(2)

    stepEditorFindMatch(editor, 1)
    expect(getEditorFindState(editor).activeIndex).toBe(0)

    stepEditorFindMatch(editor, -1)
    expect(getEditorFindState(editor).activeIndex).toBe(2)
  })
})
