/** Dictionary parsing and word validation run in the worker, or locally without Worker support. */
import nspell from 'nspell'
import type { SpellcheckLanguage } from '../../spellcheck'
import { isSpellcheckWordKnown } from './spellcheckWords'

type Spellchecker = ReturnType<typeof nspell>
const dictionaries = new Map<SpellcheckLanguage, Promise<Spellchecker>>()

/** Batches contain only distinct words, without note paths or document positions. */
export type SpellcheckJob =
  | { type: 'check'; language: SpellcheckLanguage; words: string[] }
  | { type: 'suggest'; language: SpellcheckLanguage; word: string }

const spellcheckerLoaders: Record<SpellcheckLanguage, () => Promise<Spellchecker>> = {
  en: loadEnglishSpellchecker,
  fr: loadFrenchSpellchecker
}

// Dictionary files are fetched as separate assets on first use: embedding them
// as raw strings put ~2 MB of dictionary text into the main bundle and pushed
// its parse cost onto the startup critical path.
async function loadEnglishSpellchecker() {
  const [{ default: aff }, { default: dic }] = await Promise.all([
    import('../../../../../../node_modules/dictionary-en/index.aff?raw'),
    import('../../../../../../node_modules/dictionary-en/index.dic?raw')
  ])
  return nspell({ aff, dic })
}

async function loadFrenchSpellchecker() {
  const [{ default: aff }, { default: dic }] = await Promise.all([
    import('../../../../../../node_modules/dictionary-fr/index.aff?raw'),
    import('../../../../../../node_modules/dictionary-fr/index.dic?raw')
  ])
  return nspell({ aff, dic })
}

/** Shares one load per language and allows a later retry after a load error. */
export async function runSpellcheck(job: SpellcheckJob): Promise<string[]> {
  const { language } = job
  let pending = dictionaries.get(language)
  if (!pending) {
    pending = spellcheckerLoaders[language]().catch((error) => {
      dictionaries.delete(language)
      throw error
    })
    dictionaries.set(language, pending)
  }
  const checker = await pending
  if (job.type === 'suggest') return Array.from(new Set(checker.suggest(job.word))).slice(0, 8)
  return job.words.filter((word) => !isSpellcheckWordKnown(checker, word, language))
}
