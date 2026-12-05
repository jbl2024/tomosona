import type { JSONContent } from '@tiptap/vue-3'
import { parseWikilinkTarget } from '../wikilinks'
import { TIPTAP_NODE_TYPES } from './types'

type TiptapNode = JSONContent
type TiptapMark = { type: string; attrs?: Record<string, unknown> }

/**
 * inlineHtmlToNodes
 *
 * Purpose:
 * - Convert the constrained inline HTML subset produced by markdownBlocks
 *   (`strong`/`em`/`s`/`u`/`code`/`a`/`br` plus escaped text) directly into
 *   Tiptap JSON nodes. Building a DOM element per paragraph dominated large
 *   note loads, so this fast path avoids the HTML parser entirely.
 *
 * Boundaries:
 * - Returns `null` when the input uses anything outside that subset (unknown
 *   tags, nested anchors, single-quoted or exotic attributes, unknown
 *   entities, unbalanced tags). Callers must fall back to DOM-based parsing
 *   in that case, so arbitrary pasted HTML keeps its current behavior.
 */

// Tags emitted by markdownBlocks' inline renderer (raw <u> spans are extracted
// before escaping; every other raw tag is escaped into text).
const KNOWN_TAGS = new Set(['strong', 'em', 's', 'u', 'code', 'a', 'br'])
const MARK_BY_TAG: Record<string, TiptapMark> = {
  strong: { type: 'bold' },
  em: { type: 'italic' },
  s: { type: 'strike' },
  u: { type: 'underline' },
  code: { type: 'code' }
}
// Entities produced by escapeHtml; anything else means foreign HTML → bail.
const KNOWN_ENTITY_RE = /&(?!(?:amp|lt|gt|quot|#39);)/

/** Dedupes marks; a code mark always wins, matching the DOM-based path. */
export function normalizeMarks(marks: TiptapMark[]): TiptapMark[] {
  if (!marks.length) return []

  const codeMark = marks.find((mark) => mark.type === 'code')
  if (codeMark) return [{ type: 'code' }]

  const normalized: TiptapMark[] = []
  const seen = new Set<string>()

  for (const mark of marks) {
    const key = `${mark.type}:${JSON.stringify(mark.attrs ?? {})}`
    if (seen.has(key)) continue
    seen.add(key)
    normalized.push(mark)
  }

  return normalized
}

/** Decodes the escapeHtml entity set; returns null on any other entity. */
function decodeInlineEntities(value: string): string | null {
  if (!value.includes('&')) return value
  if (KNOWN_ENTITY_RE.test(value)) return null
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
}

/** Finds the `>` closing a tag, honoring double-quoted attribute values. */
function findTagEnd(html: string, from: number): number {
  let inQuote = false
  for (let i = from; i < html.length; i += 1) {
    const ch = html[i]
    if (inQuote) {
      if (ch === '"') inQuote = false
      continue
    }
    if (ch === '"') {
      inQuote = true
      continue
    }
    if (ch === "'") return -1
    if (ch === '>') return i
  }
  return -1
}

/** Parses double-quoted attributes; returns null on anything else. */
function parseAttrs(attrSrc: string): Record<string, string> | null {
  const remainder = attrSrc.replace(/[a-zA-Z-]+="[^"]*"/g, '').trim()
  if (remainder) return null

  const attrs: Record<string, string> = {}
  const re = /([a-zA-Z-]+)="([^"]*)"/g
  let match: RegExpExecArray | null
  while ((match = re.exec(attrSrc)) !== null) {
    const decoded = decodeInlineEntities(match[2])
    if (decoded === null) return null
    attrs[match[1].toLowerCase()] = decoded
  }
  return attrs
}

/** Reduces inner HTML of a wikilink anchor to its decoded text content. */
function stripToText(html: string): string | null {
  const withoutTags = html.replace(/<[^>]*>/g, '')
  if (withoutTags.includes('<')) return null
  return decodeInlineEntities(withoutTags)
}

function emitText(out: TiptapNode[], raw: string, stack: Array<TiptapMark | null>): boolean {
  const text = decodeInlineEntities(raw)
  if (text === null) return false
  if (!text) return true
  const marks = normalizeMarks(stack.filter((mark): mark is TiptapMark => Boolean(mark)))
  out.push({ type: 'text', text, ...(marks.length ? { marks } : {}) })
  return true
}

/**
 * Fast-path inline HTML → Tiptap nodes conversion.
 * Returns null when the input is outside the supported subset.
 */
export function inlineHtmlToNodesFast(html: string): TiptapNode[] | null {
  const out: TiptapNode[] = []
  const stack: Array<TiptapMark | null> = []
  const openTags: string[] = []
  let i = 0

  while (i < html.length) {
    const lt = html.indexOf('<', i)
    if (lt === -1) {
      if (!emitText(out, html.slice(i), stack)) return null
      break
    }
    if (lt > i && !emitText(out, html.slice(i, lt), stack)) return null

    const gt = findTagEnd(html, lt + 1)
    if (gt === -1) return null
    const match = /^(\/?)([a-zA-Z][a-zA-Z0-9-]*)([\s\S]*)$/.exec(html.slice(lt + 1, gt))
    if (!match) return null
    const closing = match[1] === '/'
    const tag = match[2].toLowerCase()
    if (!KNOWN_TAGS.has(tag)) return null

    if (tag === 'br') {
      if (closing || match[3].trim() !== '') return null
      out.push({ type: 'hardBreak' })
      i = gt + 1
      continue
    }

    if (closing) {
      if (openTags.pop() !== tag) return null
      stack.pop()
      i = gt + 1
      continue
    }

    if (tag === 'a') {
      if (openTags.includes('a')) return null
      const attrs = parseAttrs(match[3])
      if (!attrs) return null
      const target = (attrs['data-target'] ?? attrs['data-wikilink-target'] ?? '').trim()
      if (target) {
        // A wikilink anchor becomes a single atom node; its inner HTML only
        // contributes the label text, exactly like the DOM path.
        const closeIndex = html.indexOf('</a>', gt + 1)
        const inner = closeIndex === -1 ? null : html.slice(gt + 1, closeIndex)
        if (inner === null || inner.includes('<a')) return null
        const text = stripToText(inner)
        if (text === null) return null
        const parsed = parseWikilinkTarget(target)
        const defaultLabel = parsed.anchor?.heading && !parsed.notePath ? parsed.anchor.heading : target
        const trimmed = text.trim()
        out.push({
          type: TIPTAP_NODE_TYPES.wikilink,
          attrs: {
            target,
            label: trimmed && trimmed !== defaultLabel ? trimmed : null,
            exists: true
          }
        })
        i = closeIndex + 4
        continue
      }
      const href = (attrs.href ?? '').trim()
      openTags.push('a')
      stack.push(href ? { type: 'link', attrs: { href } } : null)
      i = gt + 1
      continue
    }

    openTags.push(tag)
    stack.push(MARK_BY_TAG[tag])
    i = gt + 1
  }

  if (openTags.length > 0) return null
  return out
}
