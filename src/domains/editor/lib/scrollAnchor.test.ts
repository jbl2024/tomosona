import { describe, expect, it, vi } from 'vitest'
import type { Editor } from '@tiptap/vue-3'
import { captureScrollAnchor, restoreScrollWithAnchor } from './scrollAnchor'

function fakeHolder(top = 0, left = 0): HTMLElement {
  const el = document.createElement('div')
  el.getBoundingClientRect = () =>
    ({ top, left, right: left + 800, bottom: top + 600, width: 800, height: 600, x: left, y: top, toJSON: () => ({}) }) as DOMRect
  return el
}

function fakeEditor(opts: { hitPos?: number | null; coordsTop?: number; throwOn?: 'pos' | 'coords' }): Editor {
  return {
    view: {
      posAtCoords: vi.fn(() => {
        if (opts.throwOn === 'pos') throw new Error('no layout')
        return opts.hitPos == null ? null : { pos: opts.hitPos }
      }),
      coordsAtPos: vi.fn(() => {
        if (opts.throwOn === 'coords') throw new Error('pos out of range')
        return { top: opts.coordsTop ?? 0, bottom: 0, left: 0, right: 0 }
      })
    }
  } as unknown as Editor
}

describe('captureScrollAnchor', () => {
  it('captures the PM position at the viewport top with its viewport offset', () => {
    const holder = fakeHolder(100, 50)
    const editor = fakeEditor({ hitPos: 42, coordsTop: 130 })
    expect(captureScrollAnchor(editor, holder)).toEqual({ pos: 42, viewOffset: 30 })
  })

  it('returns null when no position is hit or layout is unavailable', () => {
    const holder = fakeHolder()
    expect(captureScrollAnchor(fakeEditor({ hitPos: null }), holder)).toBeNull()
    expect(captureScrollAnchor(fakeEditor({ throwOn: 'pos' }), holder)).toBeNull()
  })
})

describe('restoreScrollWithAnchor', () => {
  it('restores the exact scrollTop from the anchor', () => {
    const holder = fakeHolder(100, 0)
    holder.scrollTop = 0
    const editor = fakeEditor({ coordsTop: 900 })
    // Anchor was captured 30px below the viewport top.
    restoreScrollWithAnchor(editor, holder, { pos: 42, viewOffset: 30 }, 555)
    // coords.top(900) - rect.top(100) - viewOffset(30) = 770
    expect(holder.scrollTop).toBe(770)
  })

  it('falls back to the raw offset when the anchor no longer maps into the doc', () => {
    const holder = fakeHolder(0, 0)
    const editor = fakeEditor({ throwOn: 'coords' })
    restoreScrollWithAnchor(editor, holder, { pos: 42, viewOffset: 30 }, 555)
    expect(holder.scrollTop).toBe(555)
  })

  it('uses the raw offset when there is no anchor', () => {
    const holder = fakeHolder(0, 0)
    const editor = fakeEditor({})
    restoreScrollWithAnchor(editor, holder, null, 432)
    expect(holder.scrollTop).toBe(432)
  })

  it('clamps the restored offset to zero', () => {
    const holder = fakeHolder(0, 0)
    const editor = fakeEditor({ coordsTop: 10 })
    restoreScrollWithAnchor(editor, holder, { pos: 42, viewOffset: 500 }, 0)
    expect(holder.scrollTop).toBe(0)
  })
})
