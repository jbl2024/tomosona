import { Extension, type Editor } from '@tiptap/vue-3'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import { AddMarkStep, RemoveMarkStep } from '@tiptap/pm/transform'
import { Plugin, PluginKey, type EditorState, type Transaction } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import nspell from 'nspell'
import { resolveSpellcheckLanguage, type SpellcheckLanguage } from '../../../lib/spellcheck'

/**
 * ProseMirror spellcheck decorations for the editor body.
 *
 * Boundary:
 * - Owns token scanning, dictionary loading, and decoration generation.
 * - Does not decide note language; callers inject the language resolver.
 */
type Spellchecker = ReturnType<typeof nspell>

// Nodes are immutable; relative ranges survive edits before an unchanged block.
type SpellcheckScanOptions = {
  isWordIgnored?: (word: string) => boolean
  textblockCache?: WeakMap<ProseMirrorNode, SpellcheckDecorationRange[]>
}

type SpellcheckPluginState = {
  language: SpellcheckLanguage
  decorations: DecorationSet
}

type SpellcheckRefreshMeta = {
  type: 'refresh'
  language?: SpellcheckLanguage
  enabled?: boolean
}

export type SpellcheckDecorationRange = {
  from: number
  to: number
}

export type SpellcheckWordHit = {
  from: number
  to: number
  word: string
  language: SpellcheckLanguage
}

export type SpellcheckExtensionOptions = {
  getLanguage: () => SpellcheckLanguage
  isEnabled?: () => boolean
  isWordIgnored?: (word: string) => boolean
}

const SPELLCHECK_TOKEN_RE = /[\p{L}]+(?:[’'-][\p{L}]+)*/gu
const SPELLCHECK_CODE_MARK_NAMES = new Set(['code'])
const SPELLCHECK_REFRESH_KEY = new PluginKey<SpellcheckPluginState>('tomosona-spellcheck')

export function normalizeSpellcheckToken(token: string): string {
  return String(token ?? '')
    .normalize('NFC')
    .trim()
    .toLowerCase()
}

function normalizeSpellcheckComparisonToken(token: string): string {
  return normalizeSpellcheckToken(token)
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .replace(/['’\-]/g, '')
}

/**
 * Normalizes common orthographic variants so near-identical French spellings
 * such as "orthographe" and "orthografe" score as a single obvious fix.
 */
function normalizeSpellcheckPhoneticToken(token: string): string {
  return normalizeSpellcheckComparisonToken(token)
    .replace(/ph/g, 'f')
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
}

function spellcheckJaroWinklerSimilarity(left: string, right: string): number {
  if (left === right) return 1
  if (!left || !right) return 0

  const leftLength = left.length
  const rightLength = right.length
  const matchDistance = Math.max(0, Math.floor(Math.max(leftLength, rightLength) / 2) - 1)
  const leftMatches = new Array<boolean>(leftLength).fill(false)
  const rightMatches = new Array<boolean>(rightLength).fill(false)

  let matches = 0
  for (let leftIndex = 0; leftIndex < leftLength; leftIndex += 1) {
    const start = Math.max(0, leftIndex - matchDistance)
    const end = Math.min(rightLength, leftIndex + matchDistance + 1)
    for (let rightIndex = start; rightIndex < end; rightIndex += 1) {
      if (rightMatches[rightIndex]) continue
      if (left[leftIndex] !== right[rightIndex]) continue
      leftMatches[leftIndex] = true
      rightMatches[rightIndex] = true
      matches += 1
      break
    }
  }

  if (!matches) return 0

  let transpositions = 0
  let rightIndex = 0
  for (let leftIndex = 0; leftIndex < leftLength; leftIndex += 1) {
    if (!leftMatches[leftIndex]) continue
    while (rightIndex < rightLength && !rightMatches[rightIndex]) rightIndex += 1
    if (rightIndex < rightLength && left[leftIndex] !== right[rightIndex]) {
      transpositions += 1
    }
    rightIndex += 1
  }

  const jaro =
    (
      matches / leftLength +
      matches / rightLength +
      (matches - transpositions / 2) / matches
    ) / 3

  let prefix = 0
  const prefixLimit = Math.min(4, leftLength, rightLength)
  while (prefix < prefixLimit && left[prefix] === right[prefix]) {
    prefix += 1
  }

  return jaro + prefix * 0.1 * (1 - jaro)
}

/**
 * Returns a heuristic confidence score for a suggestion.
 */
export function calculateSpellcheckSuggestionConfidence(original: string, suggestion: string): number {
  const normalizedOriginal = normalizeSpellcheckComparisonToken(original)
  const normalizedSuggestion = normalizeSpellcheckComparisonToken(suggestion)
  if (!normalizedOriginal || !normalizedSuggestion) return 0
  const phoneticOriginal = normalizeSpellcheckPhoneticToken(original)
  const phoneticSuggestion = normalizeSpellcheckPhoneticToken(suggestion)
  const phoneticSimilarity = spellcheckJaroWinklerSimilarity(phoneticOriginal, phoneticSuggestion)
  const directSimilarity = spellcheckJaroWinklerSimilarity(normalizedOriginal, normalizedSuggestion)
  return Math.max(directSimilarity, phoneticSimilarity)
}

function getSpellcheckTokenCaseStyle(token: string): 'upper' | 'title' | 'lower' | 'mixed' {
  const letters = Array.from(String(token ?? '').normalize('NFC')).filter((character) => /\p{L}/u.test(character)).join('')
  if (!letters) return 'mixed'
  if (letters === letters.toLocaleUpperCase()) return 'upper'
  if (letters === letters.toLocaleLowerCase()) return 'lower'

  const firstLetter = Array.from(String(token ?? '').normalize('NFC')).find((character) => /\p{L}/u.test(character))
  if (firstLetter && firstLetter === firstLetter.toLocaleUpperCase()) {
    const restLetters = Array.from(String(token ?? '').normalize('NFC'))
      .filter((character) => /\p{L}/u.test(character))
      .slice(1)
      .join('')
    if (restLetters === restLetters.toLocaleLowerCase()) return 'title'
  }

  return 'mixed'
}

function capitalizeSpellcheckSuggestion(value: string): string {
  const lower = String(value ?? '').toLocaleLowerCase()
  const chars = Array.from(lower)
  const letterIndex = chars.findIndex((character) => /\p{L}/u.test(character))
  if (letterIndex < 0) return lower
  chars[letterIndex] = chars[letterIndex].toLocaleUpperCase()
  return chars.join('')
}

/**
 * Adapts a suggestion to the casing of the original token.
 */
export function applySpellcheckSuggestionCase(original: string, suggestion: string): string {
  const style = getSpellcheckTokenCaseStyle(original)
  if (style === 'upper') return suggestion.toLocaleUpperCase()
  if (style === 'title') return capitalizeSpellcheckSuggestion(suggestion)
  if (style === 'lower') return suggestion.toLocaleLowerCase()
  return suggestion
}

export type SpellcheckSuggestionPresentation = {
  mode: 'single' | 'list'
  primarySuggestion: string | null
  confidence: number
}

export type SpellcheckSuggestionRank = {
  suggestion: string
  confidence: number
}

const SPELLCHECK_CONFIDENCE_THRESHOLD = 0.95

/**
 * Chooses whether a popup should expose a single primary action or a list.
 */
export function resolveSpellcheckSuggestionPresentation(
  original: string,
  suggestions: string[]
): SpellcheckSuggestionPresentation {
  const rankedSuggestions = rankSpellcheckSuggestions(original, suggestions)
  const firstSuggestion = rankedSuggestions[0] ?? null
  if (!firstSuggestion) {
    return {
      mode: 'list',
      primarySuggestion: null,
      confidence: 0
    }
  }

  const confidence = firstSuggestion.confidence
  if (rankedSuggestions.length === 1 && confidence >= SPELLCHECK_CONFIDENCE_THRESHOLD) {
    return {
      mode: 'single',
      primarySuggestion: firstSuggestion.suggestion,
      confidence
    }
  }

  return {
    mode: 'list',
    primarySuggestion: firstSuggestion.suggestion,
    confidence
  }
}

/**
 * Ranks suggestions from most likely fix to least likely fix.
 */
export function rankSpellcheckSuggestions(
  original: string,
  suggestions: string[]
): SpellcheckSuggestionRank[] {
  const normalizedOriginal = normalizeSpellcheckComparisonToken(original)
  const ranked = Array.from(new Set(suggestions))
    .map((suggestion) => {
      const normalizedSuggestion = normalizeSpellcheckComparisonToken(suggestion)
      if (!normalizedSuggestion || normalizedSuggestion === normalizedOriginal) return null
      return {
        suggestion: applySpellcheckSuggestionCase(original, suggestion),
        confidence: calculateSpellcheckSuggestionConfidence(original, suggestion)
      }
    })
    .filter((entry): entry is SpellcheckSuggestionRank => Boolean(entry))

  const seen = new Set<string>()
  return ranked
    .sort((left, right) => {
      if (right.confidence !== left.confidence) return right.confidence - left.confidence
      return left.suggestion.localeCompare(right.suggestion)
    })
    .filter((entry) => {
      const normalizedSuggestion = normalizeSpellcheckToken(entry.suggestion)
      if (seen.has(normalizedSuggestion)) return false
      seen.add(normalizedSuggestion)
      return true
    })
}

const spellcheckerCache = new Map<SpellcheckLanguage, Spellchecker>()
// In-flight loads are shared so a deferred warmup and a first editor open never
// parse the same dictionary twice.
const spellcheckerPending = new Map<SpellcheckLanguage, Promise<Spellchecker>>()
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

function getSpellchecker(language: SpellcheckLanguage): Spellchecker | null {
  return spellcheckerCache.get(language) ?? null
}

async function ensureSpellchecker(language: SpellcheckLanguage): Promise<Spellchecker> {
  const cached = getSpellchecker(language)
  if (cached) return cached

  const pending = spellcheckerPending.get(language)
  if (pending) return pending

  const loader = spellcheckerLoaders[language]
  const loading = loader().then((spellchecker) => {
    spellcheckerCache.set(language, spellchecker)
    spellcheckerPending.delete(language)
    return spellchecker
  })
  spellcheckerPending.set(language, loading)
  return loading
}

function isCodeTextNode(node: ProseMirrorNode): boolean {
  return node.marks.some((mark) => SPELLCHECK_CODE_MARK_NAMES.has(mark.type.name) || Boolean(mark.type.spec.code))
}

function isIgnoredTextblock(node: ProseMirrorNode): boolean {
  return Boolean(node.type.spec.code) || node.type.name === 'codeBlock'
}

/** Builds the inline decoration used for every misspelled range. */
function createSpellcheckInlineDecoration(from: number, to: number): Decoration {
  return Decoration.inline(from, to, {
    class: 'tomosona-spellcheck-error',
    'data-spellcheck-error': 'true'
  })
}

function collectSpellcheckDecorations(
  doc: ProseMirrorNode,
  language: SpellcheckLanguage,
  spellchecker: Spellchecker,
  options?: SpellcheckScanOptions
): DecorationSet {
  const decorations = collectSpellcheckDecorationRanges(doc, language, spellchecker, options).map((range) =>
    createSpellcheckInlineDecoration(range.from, range.to)
  )

  return DecorationSet.create(doc, decorations)
}

/**
 * Collects block-relative misspelled ranges for a single textblock.
 *
 * Reuses the per-block cache when the node is unchanged; otherwise scans and
 * stores block-relative ranges so later transactions can reuse them.
 */
function collectSpellcheckTextblockRanges(
  node: ProseMirrorNode,
  language: SpellcheckLanguage,
  spellchecker: Spellchecker,
  options?: SpellcheckScanOptions
): SpellcheckDecorationRange[] {
  const cached = options?.textblockCache?.get(node)
  if (cached) return cached

  const blockRanges: SpellcheckDecorationRange[] = []
  node.descendants((child, childPos) => {
    if (!child.isText || !child.text || isCodeTextNode(child)) return true

    const basePos = childPos + 1
    let match: RegExpExecArray | null
    SPELLCHECK_TOKEN_RE.lastIndex = 0
    while ((match = SPELLCHECK_TOKEN_RE.exec(child.text)) !== null) {
      const token = match[0]
      if (!isSpellcheckWordIgnored(token, options) && !isSpellcheckWordKnown(spellchecker, token, language)) {
        const from = basePos + match.index
        const to = from + token.length
        blockRanges.push({ from, to })
      }
    }

    return true
  })

  options?.textblockCache?.set(node, blockRanges)
  return blockRanges
}

/**
 * Collects raw ranges for all misspelled tokens in a document.
 *
 * Exported for tests and for keeping the decoration builder itself trivial.
 * An optional cache stores block-relative ranges; discard it whenever language,
 * dictionary, or ignored-word rules change. Weak keys do not retain deleted nodes.
 */
export function collectSpellcheckDecorationRanges(
  doc: ProseMirrorNode,
  language: SpellcheckLanguage,
  spellchecker: Spellchecker,
  options?: SpellcheckScanOptions
): SpellcheckDecorationRange[] {
  const ranges: SpellcheckDecorationRange[] = []

  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true
    if (isIgnoredTextblock(node)) return false

    for (const range of collectSpellcheckTextblockRanges(node, language, spellchecker, options)) {
      ranges.push({ from: pos + range.from, to: pos + range.to })
    }
    return false
  })

  return ranges
}

/**
 * Collects document ranges affected by a transaction, in final-document coordinates.
 *
 * Each step map exposes its new-side range; mapping it through the remaining
 * step maps yields the affected range on the final document. Deletions report
 * an empty range that is widened by one position so the touched block still
 * gets rescanned. Mark steps have empty maps, so their own range is used.
 */
function collectTransactionChangedRanges(tr: Transaction): { from: number; to: number }[] {
  const ranges: { from: number; to: number }[] = []
  tr.steps.forEach((step, index) => {
    if (step instanceof AddMarkStep || step instanceof RemoveMarkStep) {
      const rest = tr.mapping.slice(index + 1)
      const from = rest.map(Math.max(0, step.from), -1)
      const to = rest.map(step.to, 1)
      ranges.push({ from, to: Math.max(to, from + 1) })
      return
    }
    tr.mapping.maps[index].forEach((_oldStart, _oldEnd, newStart, newEnd) => {
      const rest = tr.mapping.slice(index + 1)
      const from = rest.map(newStart, -1)
      const to = rest.map(newEnd, 1)
      ranges.push({ from, to: Math.max(to, from + 1) })
    })
  })
  return ranges
}

/**
 * Finds textblocks intersecting the changed ranges, with a one-position margin
 * so insertions at block boundaries include both adjacent blocks.
 */
function collectChangedTextblocks(
  doc: ProseMirrorNode,
  ranges: { from: number; to: number }[]
): { node: ProseMirrorNode; pos: number }[] {
  const blocks: { node: ProseMirrorNode; pos: number }[] = []
  const seen = new Set<number>()
  for (const range of ranges) {
    const from = Math.max(0, range.from - 1)
    const to = Math.min(doc.content.size, range.to + 1)
    doc.nodesBetween(from, to, (node, pos) => {
      if (!node.isTextblock) return true
      if (!seen.has(pos)) {
        seen.add(pos)
        blocks.push({ node, pos })
      }
      return false
    })
  }
  return blocks
}

/**
 * Updates decorations incrementally after a document change.
 *
 * Unchanged textblocks keep their mapped decorations; only textblocks
 * intersecting the transaction's changed ranges are removed and rescanned.
 * Full scans stay reserved for plugin init and explicit refresh metas.
 */
function updateSpellcheckState(
  pluginState: SpellcheckPluginState,
  tr: Transaction,
  doc: ProseMirrorNode,
  language: SpellcheckLanguage,
  enabled: boolean,
  options?: SpellcheckScanOptions
): SpellcheckPluginState {
  if (!enabled) {
    return { language, decorations: DecorationSet.empty }
  }
  if (language !== pluginState.language) {
    return buildSpellcheckState(doc, language, true, options)
  }
  const spellchecker = getSpellchecker(language)
  if (!spellchecker) {
    return { language, decorations: DecorationSet.empty }
  }

  const mapped = pluginState.decorations.map(tr.mapping, doc)
  const changedRanges = collectTransactionChangedRanges(tr)
  if (!changedRanges.length) {
    return { language, decorations: mapped }
  }

  const removed: Decoration[] = []
  const added: Decoration[] = []
  for (const block of collectChangedTextblocks(doc, changedRanges)) {
    // Decorations never cross textblock boundaries; the content range avoids
    // removing a neighbor block's decoration that ends at this block's start.
    for (const decoration of mapped.find(block.pos + 1, block.pos + block.node.nodeSize - 1)) {
      removed.push(decoration)
    }
    if (isIgnoredTextblock(block.node)) continue
    for (const range of collectSpellcheckTextblockRanges(block.node, language, spellchecker, options)) {
      added.push(
        createSpellcheckInlineDecoration(block.pos + range.from, block.pos + range.to)
      )
    }
  }
  // Loading/pasting many blocks should update the decoration tree once, rather
  // than copy its growing structure for each misspelled word.
  return { language, decorations: mapped.remove(removed).add(doc, added) }
}

function isSpellcheckWordIgnored(
  token: string,
  options?: SpellcheckScanOptions
): boolean {
  const normalized = normalizeSpellcheckToken(token)
  if (!normalized) return false
  return Boolean(options?.isWordIgnored?.(normalized) ?? false)
}

function isSpellcheckWordKnown(spellchecker: Spellchecker, token: string, language: SpellcheckLanguage): boolean {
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

function buildSpellcheckState(
  doc: ProseMirrorNode,
  language: SpellcheckLanguage,
  enabled: boolean,
  options?: SpellcheckScanOptions
): SpellcheckPluginState {
  if (!enabled) {
    return {
      language,
      decorations: DecorationSet.empty
    }
  }
  const spellchecker = getSpellchecker(language)
  const decorations = spellchecker ? collectSpellcheckDecorations(doc, language, spellchecker, options) : DecorationSet.empty
  return {
    language,
    decorations
  }
}

/**
 * Returns the misspelled word hit under a document position when the spellcheck
 * plugin has already decorated it.
 */
export function getSpellcheckWordHitAtPos(editorState: EditorState, pos: number): SpellcheckWordHit | null {
  const pluginState = SPELLCHECK_REFRESH_KEY.getState(editorState)
  if (!pluginState) return null
  const matches = pluginState.decorations.find(Math.max(0, pos - 1), pos + 1)
  const hit = matches[0]
  if (!hit) return null
  const word = editorState.doc.textBetween(hit.from, hit.to, '\n', '\0').trim()
  if (!word) return null
  return {
    from: hit.from,
    to: hit.to,
    word,
    language: pluginState.language
  }
}

/**
 * Returns the misspelled word hit covered by a selection range, if any.
 */
export function getSpellcheckWordHitAtRange(editorState: EditorState, from: number, to: number): SpellcheckWordHit | null {
  const pluginState = SPELLCHECK_REFRESH_KEY.getState(editorState)
  if (!pluginState) return null
  const start = Math.max(0, Math.min(from, to))
  const end = Math.max(0, Math.max(from, to))
  const matches = pluginState.decorations.find(start, end)
  const hit = matches[0]
  if (!hit) return null
  const word = editorState.doc.textBetween(hit.from, hit.to, '\n', '\0').trim()
  if (!word) return null
  return {
    from: hit.from,
    to: hit.to,
    word,
    language: pluginState.language
  }
}

/**
 * Returns ranked suggestions for a misspelled word using the cached dictionary.
 */
export async function getSpellcheckSuggestions(language: SpellcheckLanguage, word: string): Promise<string[]> {
  const spellchecker = await ensureSpellchecker(language)
  return Array.from(new Set(spellchecker.suggest(word))).slice(0, 8)
}

/**
 * Warms both bundled dictionaries so the first editor open does not pay the
 * nspell construction cost on the critical path.
 */
export async function warmupSpellcheckDictionaries(): Promise<void> {
  await Promise.allSettled([ensureSpellchecker('en'), ensureSpellchecker('fr')])
}

function requestSpellcheckerRefresh(
  view: { dispatch: (transaction: Transaction) => void; state: EditorState; isDestroyed?: boolean },
  language: SpellcheckLanguage,
  getLanguage: () => SpellcheckLanguage,
  getEnabled: () => boolean
) {
  if (!getEnabled()) return
  void ensureSpellchecker(language)
    .then(() => {
      if (view.isDestroyed) return
      if (getLanguage() !== language) return
      view.dispatch(view.state.tr.setMeta(SPELLCHECK_REFRESH_KEY, { type: 'refresh', language, enabled: true } satisfies SpellcheckRefreshMeta))
    })
    .catch((err: unknown) => {
      console.error('[spellcheck] failed to load dictionary', err)
    })
}

export const SpellcheckExtension = Extension.create<SpellcheckExtensionOptions>({
  name: 'spellcheck',

  addProseMirrorPlugins() {
    const getLanguage = this.options.getLanguage
    const getEnabled = this.options.isEnabled ?? (() => true)
    const isWordIgnored = this.options.isWordIgnored
    // Per-editor cache: refreshes also cover dictionary and ignored-word changes.
    let textblockCache = new WeakMap<ProseMirrorNode, SpellcheckDecorationRange[]>()

    return [
      new Plugin<SpellcheckPluginState>({
        key: SPELLCHECK_REFRESH_KEY,
        state: {
          init: (_, state) => {
            const language = getLanguage()
            return buildSpellcheckState(state.doc, language, getEnabled(), { isWordIgnored, textblockCache })
          },
          apply(tr, pluginState, _oldState, newState) {
            const meta = tr.getMeta(SPELLCHECK_REFRESH_KEY) as SpellcheckRefreshMeta | undefined
            const language = meta?.language ?? pluginState.language
            const enabled = meta?.enabled ?? getEnabled()

            if (meta?.type === 'refresh') {
              textblockCache = new WeakMap()
              return buildSpellcheckState(newState.doc, language, enabled, { isWordIgnored, textblockCache })
            }

            if (tr.docChanged) {
              // Map existing decorations and rescan only the changed blocks;
              // rebuilding the whole set per keystroke does not scale to long documents.
              return updateSpellcheckState(pluginState, tr, newState.doc, language, enabled, { isWordIgnored, textblockCache })
            }

            return pluginState
          }
        },
        view(view) {
          let requestedLanguage: SpellcheckLanguage | null = null
          let requestedEnabled: boolean | null = null

          const ensureLanguage = () => {
            const language = getLanguage()
            const enabled = getEnabled()
            if (!enabled) {
              requestedLanguage = language
              requestedEnabled = false
              return
            }
            if (requestedLanguage === language && requestedEnabled === enabled) return
            requestedLanguage = language
            requestedEnabled = enabled
            requestSpellcheckerRefresh(view, language, getLanguage, getEnabled)
          }

          ensureLanguage()

          return {
            update() {
              ensureLanguage()
            }
          }
        },
        props: {
          decorations(state) {
            return SPELLCHECK_REFRESH_KEY.getState(state)?.decorations ?? DecorationSet.empty
          }
        }
      })
    ]
  }
})

export function getSpellcheckState(editorState: EditorState): SpellcheckPluginState {
  return SPELLCHECK_REFRESH_KEY.getState(editorState) ?? {
    language: resolveSpellcheckLanguage(),
    decorations: DecorationSet.empty
  }
}

/**
 * Triggers a synchronous refresh transaction for an already mounted editor.
 */
export function refreshSpellcheckDecorations(editor: Editor, language: SpellcheckLanguage) {
  editor.view.dispatch(editor.state.tr.setMeta(SPELLCHECK_REFRESH_KEY, { type: 'refresh', language }))
}
