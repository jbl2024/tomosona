import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import type { FileVersion } from '../../../shared/api/apiTypes'

/**
 * Module: documentCache
 *
 * Purpose:
 * - Keep loaded ProseMirror documents in memory, keyed by workspace path and
 *   disk version, so a note moved to another pane (or reloaded without disk
 *   changes) skips the markdown parse, block conversion and doc construction
 *   instead of rebuilding the editor content from scratch.
 *
 * Invariants:
 * - A cached doc is only reused when the freshly read snapshot carries the
 *   same FileVersion (mtimeMs + size); any disk change misses the cache and
 *   triggers a normal reload that refreshes the entry.
 * - ProseMirror docs are immutable, so sharing one across editor instances is
 *   safe: transactions never mutate the shared tree.
 * - Entries are LRU-capped to bound memory on large notes.
 */

const MAX_ENTRIES = 6

type CacheEntry = {
  version: FileVersion
  doc: ProseMirrorNode
}

const entries = new Map<string, CacheEntry>()

/** FileVersion equality used for cache validation (same rule as the Rust side). */
export function sameFileVersion(a: FileVersion | null, b: FileVersion | null): boolean {
  return a !== null && b !== null && a.mtimeMs === b.mtimeMs && a.size === b.size
}

/**
 * Returns the cached document for `path` when `version` matches the cached
 * disk version, refreshing its LRU recency. Returns null when there is no
 * usable entry (including a null version, which cannot be validated).
 */
export function getCachedDocument(path: string, version: FileVersion | null): ProseMirrorNode | null {
  if (!version) return null
  const entry = entries.get(path)
  if (!entry || !sameFileVersion(entry.version, version)) return null
  entries.delete(path)
  entries.set(path, entry)
  return entry.doc
}

/** Stores (or refreshes) the cached document for `path`. No-op without a version or doc. */
export function cacheDocument(path: string, version: FileVersion | null, doc: ProseMirrorNode | null | undefined): void {
  if (!version || !doc) return
  entries.delete(path)
  entries.set(path, { version, doc })
  while (entries.size > MAX_ENTRIES) {
    const oldest = entries.keys().next()
    if (oldest.done) break
    entries.delete(oldest.value)
  }
}

/** Drops the cached document for `path` (e.g. when the file is removed). */
export function dropCachedDocument(path: string): void {
  entries.delete(path)
}

/** Clears the whole cache. Used by tests. */
export function clearDocumentCache(): void {
  entries.clear()
}
