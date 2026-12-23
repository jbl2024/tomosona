import { describe, expect, it, vi } from 'vitest'
import { Editor } from '@tiptap/vue-3'
import { DecorationSet } from '@tiptap/pm/view'
import StarterKit from '@tiptap/starter-kit'
import { collectSpellcheckDecorationRanges, SpellcheckExtension, getSpellcheckState, getSpellcheckSuggestions, refreshSpellcheckDecorations } from './Spellcheck'

vi.setConfig({ testTimeout: 15000 })

async function waitForCheck(editor: Editor) {
  await vi.waitFor(() => expect(getSpellcheckState(editor.state).pending).toBeNull())
}

describe('SpellcheckExtension', () => {
  it('adds the spellcheck extension without changing the editor contract', () => {
    const editor = new Editor({
      content: '<p>Hello wrld</p>',
      extensions: [
        StarterKit,
        SpellcheckExtension.configure({
          getLanguage: () => 'en'
        })
      ]
    })

    expect(editor).toBeTruthy()
    expect(editor.extensionManager.extensions.some((extension) => extension.name === 'spellcheck')).toBe(true)
    editor.destroy()
  })

  it('can be configured with a language resolver', () => {
    const getLanguage = vi.fn(() => 'fr' as const)
    const editor = new Editor({
      content: '<p>Bonjour monde</p>',
      extensions: [
        StarterKit,
        SpellcheckExtension.configure({
          getLanguage
        })
      ]
    })

    expect(editor.extensionManager.extensions.some((extension) => extension.name === 'spellcheck')).toBe(true)
    expect(getLanguage).toHaveBeenCalled()
    editor.destroy()
  })

  it('stays empty when spellcheck is disabled', () => {
    const editor = new Editor({
      content: '<p>Hello wrld</p>',
      extensions: [
        StarterKit,
        SpellcheckExtension.configure({
          getLanguage: () => 'en',
          isEnabled: () => false
        })
      ]
    })

    expect(getSpellcheckState(editor.state).decorations.find(0, editor.state.doc.content.size)).toHaveLength(0)
    editor.destroy()
  })

  it('collects only misspelled ranges outside code and accepts hyphenated and apostrophe tokens', () => {
    const editor = new Editor({
      content: '<p>Hello wrld self-contained l\'éditeur</p><pre><code>blockd</code></pre>',
      extensions: [StarterKit]
    })

    const spellchecker = {
      correct: (word: string) => ['hello', 'self', 'contained', 'éditeur'].includes(word.toLowerCase())
    } as any

    const ranges = collectSpellcheckDecorationRanges(editor.state.doc, 'fr', spellchecker)
    const texts = ranges.map((range) => editor.state.doc.textBetween(range.from, range.to, '\n', '\0'))

    expect(texts).toEqual(['wrld'])
    expect(ranges).toHaveLength(1)
    editor.destroy()
  })

  it('skips ignored words when building decorations', () => {
    const editor = new Editor({
      content: '<p>Hello wrld</p>',
      extensions: [StarterKit]
    })

    const spellchecker = {
      correct: (word: string) => ['hello'].includes(word.toLowerCase())
    } as any

    const ranges = collectSpellcheckDecorationRanges(editor.state.doc, 'en', spellchecker, {
      isWordIgnored: (word) => word === 'wrld'
    })

    expect(ranges).toHaveLength(0)
    editor.destroy()
  })

  it('batches decorations when loading a large document into an empty editor', async () => {
    await getSpellcheckSuggestions('en', 'wrld')
    const editor = new Editor({
      content: '',
      extensions: [StarterKit, SpellcheckExtension.configure({ getLanguage: () => 'en' })]
    })
    await waitForCheck(editor)
    const add = vi.spyOn(DecorationSet.prototype, 'add')
    try {
      editor.commands.setContent('<p>Hello wrld wrld</p>'.repeat(500))
      await waitForCheck(editor)
      const ranges = getSpellcheckState(editor.state).decorations.find()
      expect(ranges).toHaveLength(1000)
      expect(ranges.every(({ from, to }) => editor.state.doc.textBetween(from, to) === 'wrld')).toBe(true)
      expect(add).toHaveBeenCalledTimes(1)
      editor.commands.setContent('<p>Hello world</p>')
      await waitForCheck(editor)
      expect(getSpellcheckState(editor.state).decorations.find()).toHaveLength(0)
    } finally {
      add.mockRestore()
      editor.destroy()
    }
  })

  it('checks only the edited block in a long document and keeps shifted ranges correct', async () => {
    await getSpellcheckSuggestions('en', 'wrld')
    const isWordIgnored = vi.fn(() => false)
    const editor = new Editor({
      content: '<p>Hello wrld</p>'.repeat(500),
      extensions: [StarterKit, SpellcheckExtension.configure({ getLanguage: () => 'en', isWordIgnored })]
    })
    try {
      // Settle the initial asynchronous dictionary refresh before measuring edits.
      await vi.waitFor(() => expect(getSpellcheckState(editor.state).decorations.find()).toHaveLength(500))
      await Promise.resolve()
      isWordIgnored.mockClear()
      editor.view.dispatch(editor.state.tr.insertText('Hello ', 1))
      await waitForCheck(editor)
      expect(isWordIgnored).toHaveBeenCalledTimes(3)
      const ranges = getSpellcheckState(editor.state).decorations.find()
      expect(ranges).toHaveLength(500)
      expect(ranges.every(({ from, to }) => editor.state.doc.textBetween(from, to) === 'wrld')).toBe(true)

      // Mark changes create a new block and must invalidate its spelling results.
      editor.view.dispatch(editor.state.tr.addMark(ranges[0].from, ranges[0].to, editor.schema.marks.code.create()))
      await waitForCheck(editor)
      expect(getSpellcheckState(editor.state).decorations.find()).toHaveLength(499)
      editor.commands.undo()
      await waitForCheck(editor)
      expect(getSpellcheckState(editor.state).decorations.find()).toHaveLength(500)

      isWordIgnored.mockImplementation(() => true)
      refreshSpellcheckDecorations(editor, 'en')
      await waitForCheck(editor)
      expect(getSpellcheckState(editor.state).decorations.find()).toHaveLength(0)
      isWordIgnored.mockImplementation(() => false)
      refreshSpellcheckDecorations(editor, 'en')
      await waitForCheck(editor)
      expect(getSpellcheckState(editor.state).decorations.find()).toHaveLength(500)
    } finally {
      editor.destroy()
    }
  })

  it('maps decorations instead of rescanning unchanged blocks after edits', async () => {
    await getSpellcheckSuggestions('en', 'wrld')
    const isWordIgnored = vi.fn(() => false)
    const editor = new Editor({
      content: '<p>alpha wrld</p><p>beta wrld</p><p>gamma wrld</p>',
      extensions: [StarterKit, SpellcheckExtension.configure({ getLanguage: () => 'en', isWordIgnored })]
    })
    try {
      const decoratedTexts = () =>
        getSpellcheckState(editor.state)
          .decorations.find()
          .map(({ from, to }) => editor.state.doc.textBetween(from, to))
          .sort()
      await vi.waitFor(() => expect(decoratedTexts()).toEqual(['wrld', 'wrld', 'wrld']))

      isWordIgnored.mockClear()
      const betaStart = editor.state.doc.child(0).nodeSize
      editor.view.dispatch(editor.state.tr.insertText('errr ', betaStart + 6))
      await waitForCheck(editor)
      expect(decoratedTexts()).toEqual(['errr', 'wrld', 'wrld', 'wrld'])
      // Only the edited block was rescanned: beta, errr, wrld.
      expect(isWordIgnored).toHaveBeenCalledTimes(3)

      editor.view.dispatch(editor.state.tr.delete(betaStart + 6, betaStart + 11))
      await waitForCheck(editor)
      expect(decoratedTexts()).toEqual(['wrld', 'wrld', 'wrld'])

      // Splitting a block keeps decorations correct on both sides.
      editor.view.dispatch(editor.state.tr.split(1 + 'alpha '.length))
      await waitForCheck(editor)
      expect(decoratedTexts()).toEqual(['wrld', 'wrld', 'wrld'])
    } finally {
      editor.destroy()
    }
  })

  it('reuses relative ranges after block insertion and deletion and refreshes language', () => {
    const editor = new Editor({ content: '<p>bonjour wrld</p><p>hello wrld</p>', extensions: [StarterKit] })
    const correct = vi.fn((word: string) => word === 'hello')
    const options = { textblockCache: new WeakMap() }
    const collect = () => collectSpellcheckDecorationRanges(editor.state.doc, 'en', { correct } as any, options)
    try {
      expect(collect()).toHaveLength(3)
      correct.mockClear()
      editor.view.dispatch(editor.state.tr.insert(0, editor.schema.nodes.paragraph.create(null, editor.schema.text('hello'))))
      expect(collect()).toHaveLength(3)
      expect(correct).toHaveBeenCalledTimes(1)
      editor.view.dispatch(editor.state.tr.delete(0, editor.state.doc.firstChild!.nodeSize))
      correct.mockClear()
      const ranges = collect()
      expect(correct).not.toHaveBeenCalled()
      expect(ranges.map(({ from, to }) => editor.state.doc.textBetween(from, to))).toEqual(['bonjour', 'wrld', 'wrld'])
      // A language refresh uses a fresh cache, even when node identities survive.
      const french = { correct: (word: string) => word === 'bonjour' }
      const refreshed = collectSpellcheckDecorationRanges(editor.state.doc, 'fr', french as any, { textblockCache: new WeakMap() })
      expect(refreshed.map(({ from, to }) => editor.state.doc.textBetween(from, to))).toEqual(['wrld', 'hello', 'wrld'])
    } finally {
      editor.destroy()
    }
  })

  it('returns ranked suggestions from the cached dictionary', async () => {
    const suggestions = await getSpellcheckSuggestions('en', 'wrld')

    expect(suggestions.length).toBeGreaterThan(0)
    expect(suggestions[0]).not.toBe('wrld')
  })
})
