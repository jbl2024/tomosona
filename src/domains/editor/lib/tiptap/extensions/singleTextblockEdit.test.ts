import { Editor } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import { describe, expect, it } from 'vitest'
import { singleTextblockEdit } from './singleTextblockEdit'

describe('singleTextblockEdit', () => {
  it('tracks a replacement and an emptied textblock inside a quote', () => {
    const editor = new Editor({ extensions: [StarterKit], content: '<blockquote><p>abc</p></blockquote>' })
    try {
      expect(singleTextblockEdit(editor.state.tr.insertText('xy', 3, 4))).toEqual({ pos: 1, oldEnd: 5, newEnd: 6 })
      expect(singleTextblockEdit(editor.state.tr.delete(2, 5))).toEqual({ pos: 1, oldEnd: 5, newEnd: 2 })
    } finally {
      editor.destroy()
    }
  })

  it('rejects splits, cross-block deletions and compound edits', () => {
    const editor = new Editor({ extensions: [StarterKit], content: '<p>abc</p><p>def</p>' })
    try {
      expect(singleTextblockEdit(editor.state.tr.split(2))).toBeNull()
      expect(singleTextblockEdit(editor.state.tr.delete(3, 7))).toBeNull()
      expect(singleTextblockEdit(editor.state.tr.insertText('x', 1).insertText('y', 2))).toBeNull()
    } finally {
      editor.destroy()
    }
  })
})
