import { describe, expect, it, vi } from 'vitest'
import { Editor } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import { createDocumentSerializer, fromTiptapDoc } from './tiptapDocToEditorBlocks'
import { editorDataToMarkdown } from '../markdownBlocks'

/** Protects incremental serialization against canonical full-document output. */
describe('document serializer', () => {
  it('reuses unchanged blocks and preserves whitespace, marks, lists, and snapshots', () => {
    const editor = new Editor({ extensions: [StarterKit], content: '<p></p><h2>Title</h2><p>Hello <strong>world</strong></p><p></p><ul><li><p>Item</p></li></ul><p></p>' })
    const serializer = createDocumentSerializer()
    const serialize = () => serializer.serializeMarkdown(serializer.serializeBlocks(editor.state.doc))
    const canonical = () => editorDataToMarkdown({ blocks: fromTiptapDoc(editor.getJSON()) })
    try {
      const snapshot = serializer.serializeBlocks(editor.state.doc)
      const original = serializer.serializeMarkdown(snapshot)
      expect(original).toBe(canonical())
      const unchanged = editor.state.doc.child(2)
      const toJSON = vi.spyOn(unchanged, 'toJSON')
      editor.view.dispatch(editor.state.tr.insertText('New ', 3))
      const updated = serializer.serializeBlocks(editor.state.doc)
      expect(updated[2]).toBe(snapshot[2])
      expect(toJSON).not.toHaveBeenCalled()
      expect(serializer.serializeMarkdown(updated)).toBe(canonical())
      // A save already in flight must retain its captured content.
      expect(serializer.serializeMarkdown(snapshot)).toBe(original)
      editor.commands.undo()
      expect(serialize()).toBe(original)
      editor.view.dispatch(editor.state.tr.delete(0, editor.state.doc.firstChild!.nodeSize))
      expect(serialize()).toBe(canonical())
      editor.commands.setContent('<p>Another document</p>')
      expect(serialize()).toBe(canonical())
    } finally {
      editor.destroy()
    }
  })

  it('caches Markdown conversion only when explicitly requested for immutable blocks', () => {
    let value = 'hello'
    const read = vi.fn(() => value)
    const block = { type: 'paragraph', data: { get text() { return read() } } }
    const blockCache = new WeakMap()
    expect(editorDataToMarkdown({ blocks: [block] }, { blockCache })).toBe('hello\n')
    read.mockClear()
    expect(editorDataToMarkdown({ blocks: [block] }, { blockCache })).toBe('hello\n')
    expect(read).not.toHaveBeenCalled()
    value = 'changed'
    expect(editorDataToMarkdown({ blocks: [block] })).toBe('changed\n')
  })
})
