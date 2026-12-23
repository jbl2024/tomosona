/** Shared word rules for local scans and the dictionary worker. */
import type { SpellcheckLanguage } from '../../spellcheck'

/** Accepts dictionary words, French contractions and valid hyphenated compounds. */
export function isSpellcheckWordKnown(spellchecker: { correct: (word: string) => boolean }, token: string, language: SpellcheckLanguage): boolean {
  if (spellchecker.correct(token)) return true

  if (language === 'fr' && token.includes("'")) {
    const parts = token.split(/['’]/g).filter(Boolean)
    if (parts.length >= 2) {
      const trailing = parts[parts.length - 1]
      if (trailing && spellchecker.correct(trailing)) {
        return true
      }
    }
  }

  if (token.includes('-')) {
    const parts = token.split('-').filter(Boolean)
    if (parts.length > 1 && parts.every((part) => spellchecker.correct(part))) {
      return true
    }
  }

  return false
}
