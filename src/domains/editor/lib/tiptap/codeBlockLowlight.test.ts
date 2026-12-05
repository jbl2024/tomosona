import { describe, expect, it } from 'vitest'
import {
  codeBlockLanguageNames,
  codeBlockLowlight,
  ensureCodeBlockLanguage,
  resolveCodeBlockLanguage
} from './codeBlockLowlight'

describe('codeBlockLowlight', () => {
  it('resolves fence labels and aliases to canonical grammar names', () => {
    expect(resolveCodeBlockLanguage('python')).toBe('python')
    expect(resolveCodeBlockLanguage('HTML')).toBe('xml')
    expect(resolveCodeBlockLanguage('js')).toBe('javascript')
    expect(resolveCodeBlockLanguage('c++')).toBe('cpp')
    expect(resolveCodeBlockLanguage('yml')).toBe('yaml')
    expect(resolveCodeBlockLanguage('')).toBe('')
    expect(resolveCodeBlockLanguage('not-a-language')).toBe('')
  })

  it('exposes the common grammar catalog for the language dropdown', () => {
    expect(codeBlockLanguageNames).toContain('javascript')
    expect(codeBlockLanguageNames).toContain('xml')
    expect(codeBlockLanguageNames).toContain('plaintext')
    expect([...codeBlockLanguageNames].sort()).toEqual(codeBlockLanguageNames)
  })

  it('registers a grammar lazily on first use, including its aliases', async () => {
    await ensureCodeBlockLanguage('py')

    expect(codeBlockLowlight.listLanguages()).toContain('python')
    expect(codeBlockLowlight.registered('py')).toBe(true)
  })

  it('is idempotent and never throws for unknown or plain labels', async () => {
    await ensureCodeBlockLanguage('python')
    await ensureCodeBlockLanguage('python')
    await ensureCodeBlockLanguage('plaintext')
    await ensureCodeBlockLanguage('not-a-language')

    expect(codeBlockLowlight.listLanguages()).toContain('python')
  })
})
