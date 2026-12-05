import { describe, expect, it } from 'vitest'
import { stashDocumentViewHandoff, takeDocumentViewHandoff } from './documentViewHandoff'

describe('documentViewHandoff', () => {
  it('returns the stashed state once and clears it', () => {
    stashDocumentViewHandoff('/vault/a.md', {
      caret: { kind: 'pm-selection', from: 4, to: 9 },
      scrollTop: 320,
      scrollAnchor: { pos: 4, viewOffset: 20 }
    })

    expect(takeDocumentViewHandoff('/vault/a.md')).toEqual({
      caret: { kind: 'pm-selection', from: 4, to: 9 },
      scrollTop: 320,
      scrollAnchor: { pos: 4, viewOffset: 20 }
    })
    expect(takeDocumentViewHandoff('/vault/a.md')).toBeNull()
  })

  it('overwrites a previous entry for the same path', () => {
    stashDocumentViewHandoff('/vault/a.md', { caret: null, scrollTop: 10 })
    stashDocumentViewHandoff('/vault/a.md', { caret: null, scrollTop: 900 })

    expect(takeDocumentViewHandoff('/vault/a.md')?.scrollTop).toBe(900)
  })

  it('ignores empty paths', () => {
    stashDocumentViewHandoff('   ', { caret: null, scrollTop: 5 })
    expect(takeDocumentViewHandoff('')).toBeNull()
  })

  it('trims path keys', () => {
    stashDocumentViewHandoff('  /vault/a.md  ', { caret: null, scrollTop: 12 })

    expect(takeDocumentViewHandoff('/vault/a.md')?.scrollTop).toBe(12)
  })

  it('keeps entries independent per path', () => {
    stashDocumentViewHandoff('/vault/a.md', { caret: null, scrollTop: 1 })
    stashDocumentViewHandoff('/vault/b.md', { caret: null, scrollTop: 2 })

    expect(takeDocumentViewHandoff('/vault/a.md')?.scrollTop).toBe(1)
    expect(takeDocumentViewHandoff('/vault/b.md')?.scrollTop).toBe(2)
  })
})
