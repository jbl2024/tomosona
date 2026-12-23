import { describe, expect, it, vi } from 'vitest'
import StarterKit from '@tiptap/starter-kit'
import { Editor } from '@tiptap/vue-3'
import { useEditorNavigation } from './useEditorNavigation'

type DescNode = {
  type: { name: string }
  attrs: Record<string, unknown>
  textContent: string
  isText?: boolean
  text?: string
}

function createEditor(nodes: Array<{ node: DescNode; pos: number }>) {
  const chainState = {
    selectionPos: -1,
    scrolled: false
  }

  const holder = document.createElement('div')
  holder.className = 'editor-holder'
  Object.defineProperty(holder, 'clientHeight', { value: 400, configurable: true })
  Object.defineProperty(holder, 'scrollHeight', { value: 1200, configurable: true })
  Object.defineProperty(holder, 'scrollTop', { value: 100, writable: true, configurable: true })
  holder.getBoundingClientRect = () => ({ top: 50, left: 0, right: 800, bottom: 450, width: 800, height: 400, x: 0, y: 50, toJSON: () => ({}) }) as DOMRect
  holder.scrollTo = vi.fn((optionsOrX?: ScrollToOptions | number, _y?: number) => {
    if (typeof optionsOrX === 'number') {
      holder.scrollTop = optionsOrX
      return
    }
    holder.scrollTop = optionsOrX?.top ?? holder.scrollTop
  })

  const dom = document.createElement('div')
  dom.focus = vi.fn()
  holder.appendChild(dom)
  document.body.appendChild(holder)

  const editor = {
    state: {
      doc: {
        type: { name: 'doc' },
        forEach: (fn: (node: unknown) => void) => nodes.forEach(({ node }) => fn({ ...node, isTextblock: true })),
        descendants: (fn: (node: DescNode, pos: number) => boolean | void) => {
          for (const entry of nodes) {
            if (fn(entry.node, entry.pos) === false) return
          }
        },
        // Context scoring resolves positions to their containing block.
        resolve: () => ({ parent: { textContent: '' } })
      }
    },
    view: {
      dom,
      coordsAtPos: vi.fn((pos: number) => ({
        top: pos * 10,
        bottom: pos * 10 + 24,
        left: 20,
        right: 120
      }))
    },
    commands: {
      setTextSelection: vi.fn((pos: number) => {
        chainState.selectionPos = pos
        return true
      })
    },
    chain: () => ({
      focus: (pos?: number) => {
        if (typeof pos === 'number') chainState.selectionPos = pos
        return {
          run: () => true,
          scrollIntoView: () => ({
            run: () => {
              chainState.scrolled = true
              return true
            }
          })
        }
      }
    })
  }

  return {
    editor: editor as unknown as Editor,
    chainState,
    holder,
    coordsAtPos: editor.view.coordsAtPos,
    setTextSelection: editor.commands.setTextSelection,
    focusDom: dom.focus
  }
}

describe('useEditorNavigation', () => {
  it('reuses unchanged subtrees and updates headings after edits, undo, and editor switches', () => {
    const first = new Editor({ extensions: [StarterKit], content: '<blockquote><h2>Nested</h2><p>Body</p></blockquote><h1>End</h1>' })
    const second = new Editor({ extensions: [StarterKit], content: '<h3>Other</h3>' })
    let active = first
    const nav = useEditorNavigation({ getEditor: () => active, emitOutline: vi.fn(), normalizeHeadingAnchor: (v) => v, slugifyHeading: (v) => v, normalizeBlockId: (v) => v })
    try {
      expect(nav.parseOutlineFromDoc()).toEqual([{ level: 2, text: 'Nested' }, { level: 1, text: 'End' }])
      const unchanged = first.state.doc.firstChild!
      const walk = vi.spyOn(unchanged, 'forEach')
      const lastStart = unchanged.nodeSize
      first.view.dispatch(first.state.tr.insertText('New ', lastStart + 1))
      expect(nav.parseOutlineFromDoc()[1].text).toBe('New End')
      expect(walk).not.toHaveBeenCalled()
      first.commands.undo()
      expect(nav.parseOutlineFromDoc()[1].text).toBe('End')
      first.view.dispatch(first.state.tr.delete(0, first.state.doc.firstChild!.nodeSize))
      expect(nav.parseOutlineFromDoc()).toEqual([{ level: 1, text: 'End' }])
      active = second
      expect(nav.parseOutlineFromDoc()).toEqual([{ level: 3, text: 'Other' }])
      active = first
      expect(nav.parseOutlineFromDoc()).toEqual([{ level: 1, text: 'End' }])
    } finally {
      first.destroy()
      second.destroy()
    }
  })

  it('tracks the caret through nested headings without changing cached outline entries', () => {
    const editor = new Editor({ extensions: [StarterKit], content: '<h2>A</h2><blockquote><h3>B</h3><p>Body</p></blockquote>' })
    const nav = useEditorNavigation({ getEditor: () => editor, emitOutline: vi.fn(), normalizeHeadingAnchor: (v) => v, slugifyHeading: (v) => v, normalizeBlockId: (v) => v })
    try {
      editor.commands.setTextSelection(9)
      expect(nav.parseOutlineFromDoc(true).find((row) => row.current)?.text).toBe('B')
      editor.commands.setTextSelection(1)
      expect(nav.parseOutlineFromDoc(true).filter((row) => row.current).map((row) => row.text)).toEqual(['A'])
      expect(nav.parseOutlineFromDoc().some((row) => row.current)).toBe(false)
    } finally {
      editor.destroy()
    }
  })

  it('parses outline from body headings', () => {
    const { editor } = createEditor([
      { pos: 1, node: { type: { name: 'heading' }, attrs: { level: 1 }, textContent: 'Title heading' } },
      { pos: 8, node: { type: { name: 'heading' }, attrs: { level: 2 }, textContent: 'Section A' } },
      { pos: 18, node: { type: { name: 'heading' }, attrs: { level: 4 }, textContent: 'Section B' } }
    ])

    const nav = useEditorNavigation({
      getEditor: () => editor,
      emitOutline: () => {},
      normalizeHeadingAnchor: (heading) => heading.trim().toLowerCase().replace(/\s+/g, '-'),
      slugifyHeading: (heading) => heading.trim().toLowerCase().replace(/\s+/g, '-'),
      normalizeBlockId: (value) => value.trim().toLowerCase()
    })

    expect(nav.parseOutlineFromDoc()).toEqual([
      { level: 1, text: 'Title heading' },
      { level: 2, text: 'Section A' },
      { level: 3, text: 'Section B' }
    ])
  })

  it('reveals heading, snippet, and block anchor', async () => {
    const { editor, chainState, holder, setTextSelection, focusDom } = createEditor([
      { pos: 2, node: { type: { name: 'heading' }, attrs: { level: 2 }, textContent: 'Roadmap' } },
      { pos: 12, node: { type: { name: 'paragraph' }, attrs: {}, textContent: '', isText: true, text: 'alpha beta gamma ^task-12' } }
    ])

    const nav = useEditorNavigation({
      getEditor: () => editor,
      emitOutline: () => {},
      normalizeHeadingAnchor: (heading) => heading.trim().toLowerCase(),
      slugifyHeading: (heading) => heading.trim().toLowerCase(),
      normalizeBlockId: (value) => value.trim().toLowerCase().replace(/^\^+/, '')
    })

    await nav.revealOutlineHeading(0)
    expect(chainState.selectionPos).toBe(3)

    await nav.revealSnippet('beta')
    expect(chainState.selectionPos).toBeGreaterThan(0)

    const byHeading = await nav.revealAnchor({ heading: 'roadmap' })
    expect(byHeading).toBe(true)

    const byBlock = await nav.revealAnchor({ blockId: 'task-12' })
    expect(byBlock).toBe(true)
    expect(chainState.scrolled).toBe(false)
    expect(setTextSelection).toHaveBeenCalled()
    expect(focusDom).toHaveBeenCalled()
    expect(holder.scrollTo).toHaveBeenCalled()
    expect(holder.scrollTop).toBeGreaterThanOrEqual(0)
  })

  it('falls back to highlighted snippet segments when the full window does not match', async () => {
    const { editor, holder } = createEditor([
      { pos: 12, node: { type: { name: 'paragraph' }, attrs: {}, textContent: '', isText: true, text: 'alpha beta gamma' } }
    ])

    const nav = useEditorNavigation({
      getEditor: () => editor,
      emitOutline: () => {},
      normalizeHeadingAnchor: (heading) => heading.trim().toLowerCase(),
      slugifyHeading: (heading) => heading.trim().toLowerCase().replace(/\s+/g, '-'),
      normalizeBlockId: (value) => value.trim().toLowerCase()
    })

    await nav.revealSnippet('...truncated window <b>beta</b>...')

    // 'beta' sits at offset 6 within the text node at pos 12.
    expect(holder.scrollTo).toHaveBeenCalled()
    expect(holder.scrollTop).toBeGreaterThan(0)
  })

  it('reports whether the snippet was found so callers can retry', async () => {
    const { editor } = createEditor([
      { pos: 5, node: { type: { name: 'paragraph' }, attrs: {}, textContent: '', isText: true, text: 'alpha beta' } }
    ])

    const nav = useEditorNavigation({
      getEditor: () => editor,
      emitOutline: () => {},
      normalizeHeadingAnchor: (heading) => heading.trim().toLowerCase(),
      slugifyHeading: (heading) => heading.trim().toLowerCase().replace(/\s+/g, '-'),
      normalizeBlockId: (value) => value.trim().toLowerCase()
    })

    await expect(nav.revealSnippet('beta')).resolves.toBe(true)
    await expect(nav.revealSnippet('not in the document')).resolves.toBe(false)
  })

  it('scrolls smoothly and centers the target inside the editor holder', async () => {
    const { editor, holder } = createEditor([
      { pos: 30, node: { type: { name: 'heading' }, attrs: { level: 2 }, textContent: 'Centered Heading' } }
    ])

    const nav = useEditorNavigation({
      getEditor: () => editor,
      emitOutline: () => {},
      normalizeHeadingAnchor: (heading) => heading.trim().toLowerCase(),
      slugifyHeading: (heading) => heading.trim().toLowerCase().replace(/\s+/g, '-'),
      normalizeBlockId: (value) => value.trim().toLowerCase()
    })

    await nav.revealAnchor({ heading: 'centered-heading' })

    expect(holder.scrollTo).toHaveBeenCalledWith({
      top: 160,
      behavior: 'smooth'
    })
  })

  it('debounces outline emission', async () => {
    vi.useFakeTimers()
    const emitOutline = vi.fn()
    const { editor } = createEditor([
      { pos: 8, node: { type: { name: 'heading' }, attrs: { level: 2 }, textContent: 'Section A' } }
    ])
    const nav = useEditorNavigation({
      getEditor: () => editor,
      emitOutline,
      normalizeHeadingAnchor: (heading) => heading,
      slugifyHeading: (heading) => heading,
      normalizeBlockId: (value) => value
    })

    nav.emitOutlineSoon()
    nav.emitOutlineSoon()
    await vi.advanceTimersByTimeAsync(150)

    expect(emitOutline).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  })
})
