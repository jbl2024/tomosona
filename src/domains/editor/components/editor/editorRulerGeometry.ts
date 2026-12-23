/**
 * Owns one ruler's measured document coordinates. Only a closed edit in a
 * single top-level textblock can reuse measurements outside that block.
 */
import type { Transaction } from '@tiptap/pm/state'
import { singleTextblockEdit } from '../../lib/tiptap/extensions/singleTextblockEdit'

type Layout = { width: number; height: number; top: number; scrollHeight: number }

/** Tracks local edits between paints and discards measurements on reflow. */
export function createEditorRulerGeometry() {
  let layout: Layout | null = null
  let tops = new Map<number, number>()
  let pending: ReturnType<typeof singleTextblockEdit> = null
  const mappings: Transaction['mapping'][] = []

  function reset() {
    layout = null
    tops.clear()
    pending = null
    mappings.length = 0
  }

  function recordEdit(tr: Transaction) {
    const edit = singleTextblockEdit(tr)
    // An edit inside a table can move other cells without changing its height.
    if (!edit || tr.before.resolve(edit.pos).depth !== 0 || (pending && pending.pos !== edit.pos)) {
      reset()
      return false
    }
    pending = { ...edit, oldEnd: pending?.oldEnd ?? edit.oldEnd }
    mappings.push(tr.mapping)
    return true
  }

  // Buttons still represent the previous paint while typing is in progress.
  function currentRange(range: { from: number; to: number }) {
    let { from, to } = range
    for (const mapping of mappings) {
      from = mapping.map(from, 1)
      to = mapping.map(to, -1)
    }
    return { from, to }
  }

  function beginFrame(next: Layout, measure: (pos: number) => number) {
    const reuse = layout && layout.width === next.width && layout.height === next.height
      && layout.top === next.top && layout.scrollHeight === next.scrollHeight
    const previous = tops
    const edit = pending
    pending = null
    mappings.length = 0
    layout = next
    tops = new Map()

    return (pos: number) => {
      let top = tops.get(pos)
      if (top === undefined && reuse) {
        if (!edit || pos < edit.pos) top = previous.get(pos)
        else if (pos > edit.newEnd) top = previous.get(pos - edit.newEnd + edit.oldEnd)
      }
      if (top === undefined) {
        try {
          top = measure(pos)
        } catch {
          return 0
        }
      }
      tops.set(pos, top)
      return Math.min(100, Math.max(0, (top / next.scrollHeight) * 100))
    }
  }

  return { reset, recordEdit, currentRange, beginFrame }
}
