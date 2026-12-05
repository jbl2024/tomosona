import type { Editor } from '@tiptap/vue-3'

/**
 * Module: scrollAnchor
 *
 * Purpose:
 * - Capture and restore the editor scroll position anchored to a ProseMirror
 *   document position, not just a raw pixel offset. A raw scrollTop drifts when
 *   lazy content above the viewport (images, lazily rendered Mermaid diagrams)
 *   changes height while a tab is hidden; an anchor keeps the exact visual
 *   position because the target is a content position, not a pixel offset.
 *
 * Boundaries:
 * - Both helpers degrade to the raw scrollTop fallback when the view cannot
 *   compute coordinates (no layout, e.g. jsdom) or the anchored position no
 *   longer maps into the document after a reload.
 */

/** A viewport-anchored scroll position: PM doc pos + its Y relative to the viewport top. */
export type ScrollAnchor = {
  pos: number
  viewOffset: number
}

/**
 * Captures the anchor for the first visible position of the holder's viewport.
 * Returns null when coordinates are unavailable; callers then keep raw scrollTop.
 */
export function captureScrollAnchor(editor: Editor | null | undefined, holder: HTMLElement): ScrollAnchor | null {
  const view = editor?.view
  if (!view || typeof view.posAtCoords !== 'function' || typeof view.coordsAtPos !== 'function') return null
  try {
    const rect = holder.getBoundingClientRect()
    const hit = view.posAtCoords({ left: rect.left + 2, top: rect.top + 2 })
    if (!hit) return null
    const coords = view.coordsAtPos(hit.pos)
    return { pos: hit.pos, viewOffset: coords.top - rect.top }
  } catch {
    return null
  }
}

/**
 * Restores the holder scroll from the anchor when possible, otherwise from the
 * raw fallback offset. Must run after the target pane is visible (post v-show
 * flip) so the browser does not clamp the value against the outgoing pane.
 */
export function restoreScrollWithAnchor(
  editor: Editor | null | undefined,
  holder: HTMLElement,
  anchor: ScrollAnchor | null,
  fallbackScrollTop: number
): void {
  if (anchor && editor?.view) {
    try {
      const coords = editor.view.coordsAtPos(anchor.pos)
      const rect = holder.getBoundingClientRect()
      // Viewport coordinates describe a delta from the current scroll, not an absolute offset.
      const target = holder.scrollTop + coords.top - rect.top - anchor.viewOffset
      if (Number.isFinite(target)) {
        holder.scrollTop = Math.max(0, target)
        return
      }
    } catch {
      // Anchored position no longer maps into the doc (content changed):
      // fall through to the raw offset.
    }
  }
  holder.scrollTop = Math.max(0, fallbackScrollTop)
}
