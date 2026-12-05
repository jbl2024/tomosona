import type { PmSelectionSnapshot } from '../composables/useDocumentEditorSessions'
import type { ScrollAnchor } from './scrollAnchor'

/**
 * Reading state of a document leaving its pane: where the caret was and how far
 * the surface was scrolled. `caret` applies to the rich note editor only;
 * `scrollLeft` applies to the source editor only.
 */
export type DocumentViewHandoff = {
  caret: PmSelectionSnapshot | null
  scrollTop: number
  /** Rich-editor viewport anchor, preserved when the receiving pane reflows text. */
  scrollAnchor?: ScrollAnchor | null
  scrollLeft?: number
}

/**
 * Module: documentViewHandoff
 *
 * Purpose:
 * - Bridges the pane-local editor session stores when a tab moves to another
 *   pane. Each pane owns its own sessions, so the target pane would otherwise
 *   create a fresh session and lose the caret and scroll position.
 *
 * Boundaries:
 * - Pure in-memory handoff, single use: stashing happens synchronously before
 *   the layout mutation, the receiving editor consumes the entry when it loads
 *   the document. No persistence, no DOM.
 */

const handoffsByPath = new Map<string, DocumentViewHandoff>()

/** Stores the reading state of `path`, overwriting any previous entry. */
export function stashDocumentViewHandoff(path: string, state: DocumentViewHandoff): void {
  const trimmed = path.trim()
  if (!trimmed) return
  handoffsByPath.set(trimmed, state)
}

/**
 * Returns and clears the stored reading state of `path`, or null when nothing
 * was stashed. Taking removes the entry so a stale capture can never be
 * applied to a later, unrelated load.
 */
export function takeDocumentViewHandoff(path: string): DocumentViewHandoff | null {
  const trimmed = path.trim()
  if (!trimmed) return null
  const state = handoffsByPath.get(trimmed)
  handoffsByPath.delete(trimmed)
  return state ?? null
}
