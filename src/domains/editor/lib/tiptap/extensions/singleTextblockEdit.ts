/**
 * Detects a local edit shared by list normalization and search. Structural
 * changes and compound steps stay on their respective full-document paths.
 */
import type { Transaction } from '@tiptap/pm/state'
import { ReplaceStep } from '@tiptap/pm/transform'

/** Returns the unchanged block position and its content boundaries before and after the edit. */
export function singleTextblockEdit(tr: Transaction) {
  if (tr.steps.length !== 1) return null
  const step = tr.steps[0]
  if (!(step instanceof ReplaceStep) || step.slice.openStart || step.slice.openEnd) return null

  const start = tr.before.resolve(step.from)
  if (!start.parent.isTextblock) return null
  const oldEnd = start.end()
  if (step.to > oldEnd) return null
  return {
    pos: start.before(),
    oldEnd,
    newEnd: oldEnd + step.slice.size - (step.to - step.from)
  }
}
