import { Extension, type Editor } from '@tiptap/vue-3'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import { AddMarkStep, RemoveMarkStep } from '@tiptap/pm/transform'
import { Plugin, PluginKey, type EditorState, type Transaction } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import type nspell from 'nspell'
import { requestSpellcheck } from './spellcheckClient'
import { isSpellcheckWordKnown } from './spellcheckWords'
import { resolveSpellcheckLanguage, type SpellcheckLanguage } from '../../../lib/spellcheck'

/**
 * ProseMirror spellcheck decorations for the editor body.
 *
 * Boundary:
 * - Owns incremental token scanning and decoration updates. Dictionary work is asynchronous.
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
  enabled: boolean
  pending: 'all' | SpellcheckDecorationRange[] | null
}

type SpellcheckMeta =
  | { type: 'refresh'; language: SpellcheckLanguage }
  | { type: 'checked'; decorations: DecorationSet }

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

function visitWords(
  node: ProseMirrorNode,
  options: SpellcheckScanOptions | undefined,
  visit: (word: string, from: number) => void
) {
  node.descendants((child, childPos) => {
    if (!child.isText || !child.text || isCodeTextNode(child)) return true
    for (const match of child.text.matchAll(SPELLCHECK_TOKEN_RE)) {
      if (!options?.isWordIgnored?.(normalizeSpellcheckToken(match[0]))) {
        visit(match[0], childPos + 1 + match.index)
      }
    }
    return true
  })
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

    let local = options?.textblockCache?.get(node)
    if (!local) {
      local = []
      visitWords(node, options, (word, from) => {
        if (!isSpellcheckWordKnown(spellchecker, word, language)) local!.push({ from, to: from + word.length })
      })
      options?.textblockCache?.set(node, local)
    }
    for (const range of local) {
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

// Keep unresolved edits in final-document coordinates until a worker result
// is accepted. A selection-only transaction leaves the request valid.
function updateSpellcheckState(
  previous: SpellcheckPluginState,
  tr: Transaction,
  language: SpellcheckLanguage,
  enabled: boolean
): SpellcheckPluginState {
  const meta = tr.getMeta(SPELLCHECK_REFRESH_KEY) as SpellcheckMeta | undefined
  if (meta?.type === 'refresh' || previous.enabled !== enabled || previous.language !== language) {
    return initialState(meta?.type === 'refresh' ? meta.language : language, enabled)
  }
  if (meta?.type === 'checked') return { ...previous, decorations: meta.decorations, pending: null }
  if (!enabled || !tr.docChanged) return previous
  const decorations = previous.decorations.map(tr.mapping, tr.doc)
  if (previous.pending === 'all') return { ...previous, decorations }
  const pending = collectTransactionChangedRanges(tr)
  for (const range of previous.pending ?? []) {
    pending.push({ from: tr.mapping.map(range.from, -1), to: tr.mapping.map(range.to, 1) })
  }
  return { ...previous, decorations, pending: pending.length ? pending : null }
}

function initialState(language: SpellcheckLanguage, enabled: boolean): SpellcheckPluginState {
  return { language, enabled, decorations: DecorationSet.empty, pending: enabled ? 'all' : null }
}

async function checkPending(
  doc: ProseMirrorNode,
  state: SpellcheckPluginState,
  options: SpellcheckScanOptions
): Promise<DecorationSet> {
  const blocks = collectChangedTextblocks(doc, state.pending === 'all'
    ? [{ from: 0, to: doc.content.size }]
    : state.pending ?? [])
  const words = new Map<string, number[]>()
  const removed: Decoration[] = []
  for (const { pos, node } of blocks) {
    for (const decoration of state.decorations.find(pos + 1, pos + node.nodeSize - 1)) {
      removed.push(decoration)
    }
    if (isIgnoredTextblock(node)) continue
    visitWords(node, options, (word, offset) => {
      const starts = words.get(word)
      if (starts) starts.push(pos + offset)
      else words.set(word, [pos + offset])
    })
  }
  const added: Decoration[] = []
  if (words.size) {
    const misspelled = await requestSpellcheck({ type: 'check', language: state.language, words: [...words.keys()] })
    for (const word of misspelled) {
      for (const from of words.get(word) ?? []) {
        added.push(createSpellcheckInlineDecoration(from, from + word.length))
      }
    }
  }
  return state.decorations.remove(removed).add(doc, added)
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
  return requestSpellcheck({ type: 'suggest', language, word })
}

export const SpellcheckExtension = Extension.create<SpellcheckExtensionOptions>({
  name: 'spellcheck',

  addProseMirrorPlugins() {
    const { getLanguage, isWordIgnored } = this.options
    const getEnabled = this.options.isEnabled ?? (() => true)
    return [
      new Plugin<SpellcheckPluginState>({
        key: SPELLCHECK_REFRESH_KEY,
        state: {
          init: () => initialState(getLanguage(), getEnabled()),
          apply: (tr, previous) => updateSpellcheckState(previous, tr, getLanguage(), getEnabled())
        },
        view(view) {
          let destroyed = false
          let running = false
          const schedule = () => {
            if (destroyed || running || !getSpellcheckState(view.state).pending) return
            running = true
            // Coalesce synchronous edits and never dispatch during a view update.
            void Promise.resolve().then(async () => {
              if (destroyed) return
              const state = getSpellcheckState(view.state)
              try {
                if (!state.pending) return
                const decorations = await checkPending(view.state.doc, state, { isWordIgnored })
                if (destroyed || view.isDestroyed || getSpellcheckState(view.state) !== state) return
                if (!getEnabled() || getLanguage() !== state.language) return
                view.dispatch(view.state.tr.setMeta(SPELLCHECK_REFRESH_KEY, { type: 'checked', decorations }))
              } catch (error) {
                console.error('[spellcheck] could not check words', error)
              } finally {
                running = false
                if (!destroyed && !view.isDestroyed && getSpellcheckState(view.state) !== state) schedule()
              }
            })
          }
          schedule()
          return { update: schedule, destroy() { destroyed = true } }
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
  return SPELLCHECK_REFRESH_KEY.getState(editorState) ?? initialState(resolveSpellcheckLanguage(), false)
}

/**
 * Invalidates previous results and schedules a fresh check for a mounted editor.
 */
export function refreshSpellcheckDecorations(editor: Editor, language: SpellcheckLanguage) {
  editor.view.dispatch(editor.state.tr.setMeta(SPELLCHECK_REFRESH_KEY, { type: 'refresh', language }))
}
