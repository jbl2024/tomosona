import { Extension, type Editor } from '@tiptap/vue-3'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import { Plugin, PluginKey, type Transaction } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import { singleTextblockEdit } from './singleTextblockEdit'

export type EditorFindMatch = {
  from: number
  to: number
}

export type EditorFindPluginState = {
  query: string
  caseSensitive: boolean
  wholeWord: boolean
  matches: EditorFindMatch[]
  activeIndex: number
  decorations: DecorationSet
}

type EditorFindMeta =
  | {
    type: 'set-search'
    query?: string
    caseSensitive?: boolean
    wholeWord?: boolean
    activeIndex?: number
  }
  | {
    type: 'set-active-index'
    activeIndex: number
  }
  | {
    type: 'clear'
  }

// Block-relative matches remain valid when an unchanged node moves.
type MatchCache = WeakMap<ProseMirrorNode, EditorFindMatch[]>

const EMPTY_DECORATIONS = DecorationSet.empty

function isWordChar(value: string | undefined): boolean {
  return Boolean(value) && /[\p{L}\p{N}_]/u.test(value ?? '')
}

function normalizeQuery(query: string, caseSensitive: boolean): string {
  return caseSensitive ? query : query.toLocaleLowerCase()
}

function findMatchesInText(
  text: string,
  positionMap: number[],
  query: string,
  options: { caseSensitive: boolean; wholeWord: boolean }
): EditorFindMatch[] {
  const trimmedQuery = query.trim()
  if (!trimmedQuery) return []
  if (!text || positionMap.length !== text.length) return []

  const haystack = normalizeQuery(text, options.caseSensitive)
  const needle = normalizeQuery(trimmedQuery, options.caseSensitive)
  const matches: EditorFindMatch[] = []
  let cursor = 0

  while (cursor <= haystack.length - needle.length) {
    const index = haystack.indexOf(needle, cursor)
    if (index === -1) break

    const before = index > 0 ? text[index - 1] : undefined
    const after = index + trimmedQuery.length < text.length ? text[index + trimmedQuery.length] : undefined
    const respectsWholeWord =
      !options.wholeWord ||
      (!isWordChar(before) && !isWordChar(after))

    if (respectsWholeWord) {
      const from = positionMap[index]
      const endIndex = index + trimmedQuery.length - 1
      const to = positionMap[endIndex] + 1
      matches.push({ from, to })
    }

    cursor = index + Math.max(1, needle.length)
  }

  return matches
}

function blockRelativeMatches(
  node: ProseMirrorNode,
  query: string,
  options: { caseSensitive: boolean; wholeWord: boolean },
  cache: MatchCache
): EditorFindMatch[] {
  let local = cache.get(node)
  if (!local) {
    const positionMap: number[] = []
    node.descendants((child, childPos) => {
      if (!child.isText) return true
      const text = child.text ?? ''
      for (let index = 0; index < text.length; index += 1) {
        positionMap.push(childPos + 1 + index)
      }
      return true
    })
    local = findMatchesInText(node.textContent, positionMap, query, options)
    cache.set(node, local)
  }
  return local
}

function collectTextblockMatches(
  doc: ProseMirrorNode,
  query: string,
  options: { caseSensitive: boolean; wholeWord: boolean },
  cache: MatchCache
): EditorFindMatch[] {
  if (!query) return []
  const matches: EditorFindMatch[] = []
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true
    for (const match of blockRelativeMatches(node, query, options, cache)) {
      matches.push({ from: pos + match.from, to: pos + match.to })
    }
    return false
  })
  return matches
}

function clampActiveIndex(activeIndex: number, matchCount: number): number {
  if (matchCount <= 0) return -1
  if (activeIndex < 0) return 0
  if (activeIndex >= matchCount) return 0
  return activeIndex
}

function buildDecorations(matches: EditorFindMatch[], activeIndex: number) {
  return matches.map((match, index) =>
    Decoration.inline(match.from, match.to, {
      class: index === activeIndex
        ? 'tomosona-editor-find-match tomosona-editor-find-match--active'
        : 'tomosona-editor-find-match',
      'data-editor-find-match': index === activeIndex ? 'active' : 'true'
    })
  )
}

function buildState(
  doc: ProseMirrorNode,
  current: Pick<EditorFindPluginState, 'query' | 'caseSensitive' | 'wholeWord' | 'activeIndex'>,
  cache: MatchCache
): EditorFindPluginState {
  const query = current.query.trim()
  const matches = collectTextblockMatches(doc, query, {
    caseSensitive: current.caseSensitive,
    wholeWord: current.wholeWord
  }, cache)
  const activeIndex = query ? clampActiveIndex(current.activeIndex, matches.length) : -1

  return {
    query,
    caseSensitive: current.caseSensitive,
    wholeWord: current.wholeWord,
    matches,
    activeIndex,
    decorations: DecorationSet.create(doc, buildDecorations(matches, activeIndex))
  }
}

// A closed edit inside one block leaves earlier matches intact and shifts
// every later match by the same amount, even inside a list or a table.
function updateSearch(tr: Transaction, current: EditorFindPluginState, cache: MatchCache): EditorFindPluginState {
  const edit = singleTextblockEdit(tr)
  if (!edit) return buildState(tr.doc, current, cache)

  const block = tr.doc.nodeAt(edit.pos)
  if (!block?.isTextblock) return buildState(tr.doc, current, cache)
  const local = blockRelativeMatches(block, current.query, current, cache).map((match) => ({
    from: edit.pos + match.from, to: edit.pos + match.to
  }))
  const delta = edit.newEnd - edit.oldEnd
  const previous = current.matches
  let first = 0
  while (first < previous.length && previous[first].from < edit.pos) first++
  let after = first
  while (after < previous.length && previous[after].from < edit.oldEnd) after++

  const matches = previous.slice(0, first).concat(local)
  for (let i = after; i < previous.length; i++) {
    const match = previous[i]
    matches.push(delta ? { from: match.from + delta, to: match.to + delta } : match)
  }
  const activeIndex = clampActiveIndex(current.activeIndex, matches.length)
  // The active highlight follows its index. Adding or removing a match can
  // move it outside the edited block, so rebuild the highlights in that case.
  // If all results are local there is no decoration tree worth preserving.
  if (matches.length !== previous.length || local.length === matches.length) {
    return {
      ...current,
      matches,
      activeIndex,
      decorations: DecorationSet.create(tr.doc, buildDecorations(matches, activeIndex))
    }
  }

  let decorations = current.decorations.map(tr.mapping, tr.doc)
  if (local.length) {
    decorations = decorations.remove(decorations.find(edit.pos + 1, edit.newEnd))
      .add(tr.doc, buildDecorations(local, activeIndex - first))
  }
  return { ...current, matches, activeIndex, decorations }
}

function createEmptyState(doc: ProseMirrorNode): EditorFindPluginState {
  return {
    query: '',
    caseSensitive: false,
    wholeWord: false,
    matches: [],
    activeIndex: -1,
    decorations: DecorationSet.create(doc, [])
  }
}

export const EDITOR_FIND_PLUGIN_KEY = new PluginKey<EditorFindPluginState>('tomosona-editor-find')

export const EditorFindExtension = Extension.create({
  name: 'editorFind',
  addProseMirrorPlugins() {
    let cache: MatchCache = new WeakMap()
    return [
      new Plugin<EditorFindPluginState>({
        key: EDITOR_FIND_PLUGIN_KEY,
        state: {
          init: (_, state) => createEmptyState(state.doc),
          apply(tr, pluginState, _oldState, newState) {
            const meta = tr.getMeta(EDITOR_FIND_PLUGIN_KEY) as EditorFindMeta | undefined

            if (meta?.type === 'clear') {
              cache = new WeakMap()
              return createEmptyState(newState.doc)
            }

            if (meta?.type === 'set-active-index') {
              const activeIndex = clampActiveIndex(meta.activeIndex, pluginState.matches.length)
              return {
                ...pluginState,
                activeIndex,
                decorations: DecorationSet.create(newState.doc, buildDecorations(pluginState.matches, activeIndex))
              }
            }

            if (meta?.type === 'set-search') {
              cache = new WeakMap()
              return buildState(newState.doc, {
                query: meta.query ?? pluginState.query,
                caseSensitive: meta.caseSensitive ?? pluginState.caseSensitive,
                wholeWord: meta.wholeWord ?? pluginState.wholeWord,
                activeIndex: meta.activeIndex ?? pluginState.activeIndex
              }, cache)
            }

            if (tr.docChanged && pluginState.query) {
              return updateSearch(tr, pluginState, cache)
            }

            if (tr.docChanged) {
              return {
                ...pluginState,
                decorations: DecorationSet.create(newState.doc, [])
              }
            }

            return pluginState
          }
        },
        props: {
          decorations(state) {
            return EDITOR_FIND_PLUGIN_KEY.getState(state)?.decorations ?? null
          }
        }
      })
    ]
  }
})

export function getEditorFindState(editor: Editor | null): EditorFindPluginState {
  const state = editor ? EDITOR_FIND_PLUGIN_KEY.getState(editor.state) : null
  if (state) return state

  return {
    query: '',
    caseSensitive: false,
    wholeWord: false,
    matches: [],
    activeIndex: -1,
    decorations: EMPTY_DECORATIONS
  }
}

export function setEditorFindSearch(
  editor: Editor | null,
  payload: {
    query?: string
    caseSensitive?: boolean
    wholeWord?: boolean
    activeIndex?: number
  }
) {
  if (!editor) return
  editor.view.dispatch(editor.state.tr.setMeta(EDITOR_FIND_PLUGIN_KEY, { type: 'set-search', ...payload }))
}

export function clearEditorFind(editor: Editor | null) {
  if (!editor) return
  editor.view.dispatch(editor.state.tr.setMeta(EDITOR_FIND_PLUGIN_KEY, { type: 'clear' }))
}

export function stepEditorFindMatch(editor: Editor | null, direction: 1 | -1): EditorFindPluginState {
  const state = getEditorFindState(editor)
  if (!editor || !state.matches.length) return state

  const nextIndex = state.activeIndex < 0
    ? 0
    : (state.activeIndex + direction + state.matches.length) % state.matches.length

  editor.view.dispatch(
    editor.state.tr.setMeta(EDITOR_FIND_PLUGIN_KEY, {
      type: 'set-active-index',
      activeIndex: nextIndex
    })
  )

  return getEditorFindState(editor)
}

/** Activates one known find match without changing the current query. */
export function setEditorFindActiveMatch(editor: Editor | null, activeIndex: number): EditorFindPluginState {
  const state = getEditorFindState(editor)
  if (!editor || !state.matches.length) return state
  editor.view.dispatch(
    editor.state.tr.setMeta(EDITOR_FIND_PLUGIN_KEY, {
      type: 'set-active-index',
      activeIndex
    })
  )
  return getEditorFindState(editor)
}
