import { afterEach, describe, expect, it, vi } from 'vitest'
import { Editor } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import { ListKit } from '@tiptap/extension-list'
import { AdjacentListNormalizer } from './AdjacentListNormalizer'

const editors: Editor[] = []

function createEditor() {
  const editor = new Editor({
    element: document.createElement('div'),
    extensions: [
      StarterKit.configure({ bulletList: false, orderedList: false, listItem: false, listKeymap: false }),
      ListKit.configure({ taskItem: { nested: true } }),
      AdjacentListNormalizer
    ],
    content: {
      type: 'doc',
      content: [
        { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'First' }] }] }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Temporary separator' }] },
        { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Second' }] }] }] }
      ]
    }
  })
  editors.push(editor)
  return editor
}

afterEach(() => editors.splice(0).forEach((editor) => editor.destroy()))

describe('AdjacentListNormalizer', () => {
  it('does not look up old blocks when typing in a long plain document', () => {
    const editor = createEditor()
    editor.commands.setContent('<p>Plain paragraph</p>'.repeat(1000))
    const lookup = vi.spyOn(editor.state.doc, 'nodeAt')
    editor.view.dispatch(editor.state.tr.insertText('x', 1))
    expect(lookup).not.toHaveBeenCalled()
    expect(editor.state.doc.childCount).toBe(1000)
    expect(editor.state.doc.firstChild?.textContent).toBe('xPlain paragraph')
    lookup.mockRestore()
  })

  it('skips the list scan for consecutive edits in a non-empty paragraph', () => {
    const editor = createEditor()
    editor.commands.setContent('<p>Plain paragraph</p>'.repeat(1000))
    let state = editor.state
    for (const text of ['x', 'y', '']) {
      const tr = state.tr.insertText(text, 1, text ? 1 : 2)
      const readBlock = vi.spyOn(tr.doc, 'child')
      try {
        state = state.apply(tr)
        expect(readBlock.mock.calls.length).toBeLessThan(10)
      } finally {
        readBlock.mockRestore()
      }
    }
    expect(state.doc.firstChild?.textContent).toBe('xPlain paragraph')
  })

  it('still joins adjacent lists when the entire separator block is removed', () => {
    const editor = createEditor()
    editor.view.dispatch(editor.state.tr.insertText('x', 3))
    const { doc } = editor.state
    const boundary = doc.child(0).nodeSize
    editor.view.dispatch(editor.state.tr.delete(boundary, boundary + doc.child(1).nodeSize))
    expect(editor.state.doc.child(0).childCount).toBe(2)
    expect(editor.state.doc.child(0).textContent).toBe('xFirstSecond')
  })

  it('preserves an intentionally empty separator between lists', () => {
    const editor = createEditor()
    const content = editor.getJSON()
    content.content![1] = { type: 'paragraph', attrs: {} }
    editor.commands.setContent(content)
    editor.view.dispatch(editor.state.tr.insertText('x', 3))
    expect(editor.state.doc.child(1).type.name).toBe('paragraph')
    expect(editor.state.doc.child(2).type.name).toBe('bulletList')
  })

  it('normalizes multiple emptied separators after earlier joins shift positions', () => {
    const editor = createEditor()
    const content = editor.getJSON().content!
    editor.commands.setContent({ type: 'doc', content: [...content, content[1], content[2]] })
    const ranges: { from: number; to: number }[] = []
    editor.state.doc.forEach((node, pos) => {
      if (node.type.name === 'paragraph' && node.content.size) {
        ranges.push({ from: pos + 1, to: pos + node.nodeSize - 1 })
      }
    })
    const tr = editor.state.tr
    for (const range of ranges.reverse()) tr.delete(range.from, range.to)
    editor.view.dispatch(tr)
    expect(editor.state.doc.firstChild?.type.name).toBe('bulletList')
    expect(editor.state.doc.firstChild?.childCount).toBe(3)
  })

  it('joins matching lists when the separator text is deleted', () => {
    const editor = createEditor()
    editor.view.dispatch(editor.state.tr.insertText('!', 3))
    editor.view.dispatch(editor.state.tr.delete(3, 4))
    const firstList = editor.state.doc.child(0)
    const separator = editor.state.doc.child(1)

    editor.view.dispatch(editor.state.tr.delete(firstList.nodeSize + 1, firstList.nodeSize + separator.nodeSize - 1))

    expect(editor.getJSON().content?.[0]).toEqual(
      {
        type: 'bulletList',
        content: [
          { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'First' }] }] },
          { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Second' }] }] }
        ]
      }
    )
    expect(editor.getJSON().content?.[1]).toEqual({ type: 'paragraph' })
  })
})
