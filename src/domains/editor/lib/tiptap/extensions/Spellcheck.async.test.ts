import { Editor } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { getSpellcheckState, refreshSpellcheckDecorations, SpellcheckExtension } from './Spellcheck'
import { requestSpellcheck } from './spellcheckClient'

vi.mock('./spellcheckClient', () => ({ requestSpellcheck: vi.fn() }))

const request = vi.mocked(requestSpellcheck)
afterEach(() => request.mockReset())

describe('asynchronous spelling', () => {
  it('ignores a stale reply after edits in two blocks and rechecks the latest words', async () => {
    let finish!: (words: string[]) => void
    request.mockReturnValueOnce(new Promise((resolve) => { finish = resolve })).mockResolvedValue(['wrld'])
    const editor = new Editor({
      content: '<p>wrong wrong</p><p>word</p>',
      extensions: [StarterKit, SpellcheckExtension.configure({ getLanguage: () => 'en' })]
    })
    try {
      await vi.waitFor(() => expect(request).toHaveBeenCalledWith({ type: 'check', language: 'en', words: ['wrong', 'word'] }))
      editor.view.dispatch(editor.state.tr.insertText('correct', 1, 12))
      editor.view.dispatch(editor.state.tr.insertText('wrld', 10, 14))
      finish(['wrong'])
      await vi.waitFor(() => expect(getSpellcheckState(editor.state).pending).toBeNull())
      expect(request).toHaveBeenCalledTimes(2)
      const ranges = getSpellcheckState(editor.state).decorations.find()
      expect(ranges.map(({ from, to }) => editor.state.doc.textBetween(from, to))).toEqual(['wrld'])
    } finally { editor.destroy() }
  })

  it('loads nothing while disabled and discards results after a language change or disable', async () => {
    let enabled = false
    let language: 'en' | 'fr' = 'en'
    let finish!: (words: string[]) => void
    request.mockReturnValueOnce(new Promise((resolve) => { finish = resolve })).mockResolvedValue([])
    const editor = new Editor({
      content: '<p>bonjour</p>',
      extensions: [StarterKit, SpellcheckExtension.configure({ getLanguage: () => language, isEnabled: () => enabled })]
    })
    try {
      await Promise.resolve()
      expect(request).not.toHaveBeenCalled()
      enabled = true
      refreshSpellcheckDecorations(editor, language)
      await vi.waitFor(() => expect(request).toHaveBeenCalledOnce())
      language = 'fr'
      refreshSpellcheckDecorations(editor, language)
      finish(['bonjour'])
      await vi.waitFor(() => expect(getSpellcheckState(editor.state).pending).toBeNull())
      expect(request).toHaveBeenLastCalledWith({ type: 'check', language: 'fr', words: ['bonjour'] })
      expect(getSpellcheckState(editor.state).decorations.find()).toHaveLength(0)
      enabled = false
      refreshSpellcheckDecorations(editor, language)
      expect(getSpellcheckState(editor.state).pending).toBeNull()
      expect(request).toHaveBeenCalledTimes(2)
    } finally { editor.destroy() }
  })
})
