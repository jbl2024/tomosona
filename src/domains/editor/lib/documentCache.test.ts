import { describe, expect, it, beforeEach } from 'vitest'
import { Editor } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import {
  cacheDocument,
  clearDocumentCache,
  dropCachedDocument,
  getCachedDocument,
  sameFileVersion
} from './documentCache'

function makeDoc(text: string) {
  const editor = new Editor({
    element: document.createElement('div'),
    extensions: [StarterKit],
    content: `<p>${text}</p>`
  })
  const doc = editor.state.doc
  editor.destroy()
  return doc
}

const v1 = { mtimeMs: 1000, size: 10 }
const v2 = { mtimeMs: 2000, size: 10 }

describe('documentCache', () => {
  beforeEach(() => {
    clearDocumentCache()
  })

  it('returns the cached doc only when the version matches', () => {
    const doc = makeDoc('hello')
    cacheDocument('/vault/a.md', v1, doc)
    expect(getCachedDocument('/vault/a.md', v1)).toBe(doc)
    expect(getCachedDocument('/vault/a.md', v2)).toBeNull()
    expect(getCachedDocument('/vault/other.md', v1)).toBeNull()
  })

  it('never serves entries without a version', () => {
    const doc = makeDoc('hello')
    cacheDocument('/vault/a.md', null, doc)
    expect(getCachedDocument('/vault/a.md', null)).toBeNull()
    cacheDocument('/vault/a.md', v1, doc)
    expect(getCachedDocument('/vault/a.md', null)).toBeNull()
  })

  it('ignores empty docs', () => {
    cacheDocument('/vault/a.md', v1, undefined)
    expect(getCachedDocument('/vault/a.md', v1)).toBeNull()
  })

  it('evicts the least recently used entry beyond the cap', () => {
    const doc = makeDoc('x')
    for (let i = 0; i < 6; i += 1) {
      cacheDocument(`/vault/${i}.md`, { mtimeMs: i, size: 1 }, doc)
    }
    // Touch entry 0 so entry 1 becomes the oldest.
    expect(getCachedDocument('/vault/0.md', { mtimeMs: 0, size: 1 })).toBe(doc)
    cacheDocument('/vault/new.md', { mtimeMs: 99, size: 1 }, doc)
    expect(getCachedDocument('/vault/1.md', { mtimeMs: 1, size: 1 })).toBeNull()
    expect(getCachedDocument('/vault/0.md', { mtimeMs: 0, size: 1 })).toBe(doc)
    expect(getCachedDocument('/vault/new.md', { mtimeMs: 99, size: 1 })).toBe(doc)
  })

  it('dropCachedDocument removes a single entry', () => {
    const doc = makeDoc('x')
    cacheDocument('/vault/a.md', v1, doc)
    cacheDocument('/vault/b.md', v1, doc)
    dropCachedDocument('/vault/a.md')
    expect(getCachedDocument('/vault/a.md', v1)).toBeNull()
    expect(getCachedDocument('/vault/b.md', v1)).toBe(doc)
  })

  it('sameFileVersion compares mtime and size and rejects nulls', () => {
    expect(sameFileVersion(v1, { mtimeMs: 1000, size: 10 })).toBe(true)
    expect(sameFileVersion(v1, v2)).toBe(false)
    expect(sameFileVersion(null, v1)).toBe(false)
    expect(sameFileVersion(null, null)).toBe(false)
  })
})
