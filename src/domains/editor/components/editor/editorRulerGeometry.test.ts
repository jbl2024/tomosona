import { Editor } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createEditorRulerGeometry } from './editorRulerGeometry'

const layout = { width: 800, height: 900, top: 0, scrollHeight: 1000 }
const editors: Editor[] = []

function fixture(content = '<p>abc</p><p>def</p><p>ghi</p>') {
  const editor = new Editor({ extensions: [StarterKit], content })
  editors.push(editor)
  const geometry = createEditorRulerGeometry()
  const measure = vi.fn((pos: number) => pos * 10)
  const position = geometry.beginFrame(layout, measure)
  for (const pos of [1, 6, 11]) position(pos)
  measure.mockClear()
  return { editor, geometry, measure }
}

afterEach(() => editors.splice(0).forEach((editor) => editor.destroy()))

describe('editor ruler geometry', () => {
  it('reuses unchanged blocks, maps clicks across a burst and measures each new position once', () => {
    const { editor, geometry, measure } = fixture()
    const insert = editor.state.tr.insertText('abc', 6)
    expect(geometry.recordEdit(insert)).toBe(true)
    editor.view.dispatch(insert)
    expect(geometry.recordEdit(editor.state.tr.delete(6, 7))).toBe(true)
    expect(geometry.currentRange({ from: 11, to: 14 })).toEqual({ from: 13, to: 16 })
    const position = geometry.beginFrame(layout, measure)
    expect(position(1)).toBe(1)
    expect(position(6)).toBe(6)
    expect(position(6)).toBe(6)
    expect(position(13)).toBe(11)
    expect(measure.mock.calls).toEqual([[6]])
    expect(geometry.currentRange({ from: 13, to: 16 })).toEqual({ from: 13, to: 16 })
  })

  it.each(['width', 'height', 'top', 'scrollHeight'] as const)('remeasures if %s changes', (key) => {
    const { editor, geometry, measure } = fixture()
    geometry.recordEdit(editor.state.tr.insertText('x', 6))
    const position = geometry.beginFrame({ ...layout, [key]: layout[key] + 20 }, measure)
    position(1)
    position(12)
    expect(measure.mock.calls).toEqual([[1], [12]])
  })

  it('discards coordinates on edits to different blocks, splits and nested edits', () => {
    const { editor, geometry, measure } = fixture()
    const first = editor.state.tr.insertText('x', 1)
    geometry.recordEdit(first)
    editor.view.dispatch(first)
    expect(geometry.recordEdit(editor.state.tr.insertText('y', 7))).toBe(false)
    geometry.beginFrame(layout, measure)(1)
    expect(measure).toHaveBeenCalledWith(1)
    expect(geometry.recordEdit(editor.state.tr.split(2))).toBe(false)
    const nested = fixture('<blockquote><p>abc</p></blockquote>')
    expect(nested.geometry.recordEdit(nested.editor.state.tr.insertText('x', 2))).toBe(false)
  })
})
