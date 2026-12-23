import StarterKit from '@tiptap/starter-kit'
import { Editor } from '@tiptap/vue-3'
import { createApp, defineComponent, h, nextTick, ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { EditorFindExtension, setEditorFindSearch, stepEditorFindMatch } from '../../lib/tiptap/extensions/EditorFind'
import {
  getSpellcheckSuggestions,
  refreshSpellcheckDecorations,
  SpellcheckExtension
} from '../../lib/tiptap/extensions/Spellcheck'
import EditorRuler from './EditorRuler.vue'

async function flushRuler() {
  await nextTick()
  await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()))
  await nextTick()
}

describe('EditorRuler', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  async function mountRuler(options: { visible?: boolean; repeats?: number; ignoreWords?: () => boolean } = {}) {
    const visible = ref(options.visible ?? true)
    const rulerRef = ref<InstanceType<typeof EditorRuler> | null>(null)
    const root = document.createElement('div')
    const scroller = document.createElement('div')
    const editorRoot = document.createElement('div')
    document.body.append(root, scroller)
    scroller.appendChild(editorRoot)
    Object.defineProperties(scroller, {
      clientHeight: { configurable: true, value: 400 },
      scrollHeight: { configurable: true, value: 1200 }
    })
    const bounds = vi.spyOn(scroller, 'getBoundingClientRect').mockReturnValue({
      x: 0, y: 0, top: 0, left: 0, right: 800, bottom: 400, width: 800, height: 400,
      toJSON: () => ({})
    })
    const scrollTo = vi.fn(({ top }: ScrollToOptions) => { scroller.scrollTop = Number(top ?? 0) })
    scroller.scrollTo = scrollTo as unknown as typeof scroller.scrollTo

    const editor = new Editor({
      element: editorRoot,
      extensions: [
        StarterKit,
        EditorFindExtension,
        ...(options.ignoreWords ? [SpellcheckExtension.configure({
          getLanguage: () => 'en',
          isWordIgnored: options.ignoreWords
        })] : [])
      ],
      content: options.ignoreWords
        ? '<p>Hello wrld</p>'
        : '<h2>Heading</h2><p>Find <a href="https://example.test">linked text</a> here.</p>'.repeat(options.repeats ?? 1)
    })
    const coords = vi.spyOn(editor.view, 'coordsAtPos').mockImplementation((pos) => ({
      left: 0,
      right: 0,
      top: pos * 10,
      bottom: pos * 10 + 16
    }))
    const summaries: unknown[] = []
    const app = createApp(defineComponent({
      setup: () => () => h(EditorRuler, {
        editor,
        path: 'note.md',
        scrollElement: scroller,
        ref: rulerRef,
        visible: visible.value,
        spellcheckEnabled: Boolean(options.ignoreWords),
        onSignalSummary: (summary: unknown) => summaries.push(summary)
      })
    }))
    app.mount(root)
    await flushRuler()

    return { root, scroller, editor, coords, bounds, visible, rulerRef, summaries, scrollTo, app }
  }

  it('skips selection-only transactions and measures the scroller once per frame on large notes', async () => {
    const { editor, coords, bounds, summaries, app } = await mountRuler({ repeats: 500 })
    try {
      expect(coords).toHaveBeenCalledTimes(1000)
      expect(bounds).toHaveBeenCalledTimes(1)
      coords.mockClear()
      bounds.mockClear()
      const initialCount = summaries.length
      editor.commands.setTextSelection(3)
      await flushRuler()
      expect(coords).not.toHaveBeenCalled()
      expect(summaries).toHaveLength(initialCount)

      editor.view.dispatch(editor.state.tr.insertText('x'))
      editor.view.dispatch(editor.state.tr.insertText('y'))
      await flushRuler()
      expect(coords).toHaveBeenCalledTimes(1000)
      expect(bounds).toHaveBeenCalledTimes(1)

      setEditorFindSearch(editor, { query: 'Find' })
      await flushRuler()
      expect(summaries[summaries.length - 1]).toMatchObject({ findCount: 500 })
      coords.mockClear()
      stepEditorFindMatch(editor, 1)
      editor.commands.setTextSelection(5)
      await flushRuler()
      expect(coords).not.toHaveBeenCalled()
    } finally {
      app.unmount()
      editor.destroy()
    }
  })

  it('keeps hidden navigation and counts current without measuring or rendering markers', async () => {
    const { root, editor, coords, bounds, visible, rulerRef, summaries, scrollTo, app } = await mountRuler({ visible: false })
    try {
      editor.view.dispatch(editor.state.tr.insertText('Title ', 1))
      setEditorFindSearch(editor, { query: 'Find' })
      await flushRuler()
      expect(root.querySelector('button')).toBeNull()
      expect(coords).not.toHaveBeenCalled()
      expect(bounds).not.toHaveBeenCalled()
      expect(summaries[summaries.length - 1]).toMatchObject({ findCount: 1, linkCount: 1 })
      rulerRef.value?.navigateSignal('link', 1)
      expect(scrollTo).toHaveBeenCalledOnce()
      const { from, to } = editor.state.selection
      expect(editor.state.doc.textBetween(from, to)).toBe('linked text')

      visible.value = true
      await flushRuler()
      expect(root.querySelectorAll('button')).toHaveLength(3)
      expect(root.querySelector('.editor-ruler-heading')?.getAttribute('title')).toBe('Title Heading')
      visible.value = false
      await flushRuler()
      expect(root.querySelector('button')).toBeNull()
    } finally {
      app.unmount()
      editor.destroy()
    }
  })

  it('refreshes spelling markers when ignored words change without editing the note', async () => {
    await getSpellcheckSuggestions('en', 'wrld')
    let ignore = false
    const { root, editor, summaries, app } = await mountRuler({ ignoreWords: () => ignore })
    try {
      expect(root.querySelectorAll('.editor-ruler-signal--spellcheck')).toHaveLength(1)
      ignore = true
      refreshSpellcheckDecorations(editor, 'en')
      await flushRuler()
      expect(root.querySelectorAll('.editor-ruler-signal--spellcheck')).toHaveLength(0)
      expect(summaries[summaries.length - 1]).toMatchObject({ spellcheckCount: 0 })
    } finally {
      app.unmount()
      editor.destroy()
    }
  }, 15000)

  it('renders headings, links and active search matches, then navigates the track', async () => {
    const { root, editor, summaries, scrollTo, app } = await mountRuler()
    expect(root.querySelector('.editor-ruler-heading--h2')).toBeTruthy()
    expect(root.querySelectorAll('.editor-ruler-signal--link')).toHaveLength(1)

    setEditorFindSearch(editor, { query: 'Find' })
    await flushRuler()
    expect(root.querySelectorAll('.editor-ruler-signal--find')).toHaveLength(1)
    expect(summaries[summaries.length - 1]).toMatchObject({ path: 'note.md', findActive: true, findCount: 1, linkCount: 1 })

    const ruler = root.querySelector<HTMLElement>('.editor-ruler')!
    Object.defineProperties(ruler, { clientHeight: { configurable: true, value: 400 } })
    ruler.setPointerCapture = vi.fn()
    vi.spyOn(ruler, 'getBoundingClientRect').mockReturnValue({
      x: 0, y: 0, top: 0, left: 0, right: 24, bottom: 400, width: 24, height: 400,
      toJSON: () => ({})
    })
    ruler.dispatchEvent(Object.assign(new Event('pointerdown', { bubbles: true }), { pointerId: 1, clientY: 300 }))
    expect(scrollTo).toHaveBeenCalled()

    const viewport = root.querySelector<HTMLElement>('.editor-ruler-viewport')!
    Object.defineProperties(viewport, { clientHeight: { configurable: true, value: 80 } })
    vi.spyOn(viewport, 'getBoundingClientRect').mockReturnValue({
      x: 0, y: 120, top: 120, left: 0, right: 24, bottom: 200, width: 24, height: 80,
      toJSON: () => ({})
    })
    viewport.dispatchEvent(Object.assign(new Event('pointerdown', { bubbles: true }), { pointerId: 2, clientY: 150 }))
    ruler.dispatchEvent(Object.assign(new Event('pointermove', { bubbles: true }), { pointerId: 2, clientY: 220 }))
    expect(scrollTo).toHaveBeenCalledTimes(2)

    ruler.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'End' }))
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 1200, behavior: 'auto' })

    app.unmount()
    editor.destroy()
  })
})
