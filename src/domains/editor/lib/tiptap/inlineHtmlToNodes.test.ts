import { describe, expect, it } from 'vitest'
import { inlineHtmlToNodesFast } from './inlineHtmlToNodes'
import { toTiptapDoc } from './editorBlocksToTiptapDoc'

describe('inlineHtmlToNodesFast', () => {
  it('converts plain text without marks', () => {
    expect(inlineHtmlToNodesFast('hello world')).toEqual([{ type: 'text', text: 'hello world' }])
  })

  it('returns an empty array for empty input', () => {
    expect(inlineHtmlToNodesFast('')).toEqual([])
  })

  it('applies emphasis marks and nests them', () => {
    expect(inlineHtmlToNodesFast('<strong>bold <em>both</em> tail</strong> plain')).toEqual([
      { type: 'text', text: 'bold ', marks: [{ type: 'bold' }] },
      { type: 'text', text: 'both', marks: [{ type: 'bold' }, { type: 'italic' }] },
      { type: 'text', text: ' tail', marks: [{ type: 'bold' }] },
      { type: 'text', text: ' plain' }
    ])
  })

  it('lets the code mark win over other marks like the DOM path', () => {
    expect(inlineHtmlToNodesFast('<strong>a<code>b</code></strong>')).toEqual([
      { type: 'text', text: 'a', marks: [{ type: 'bold' }] },
      { type: 'text', text: 'b', marks: [{ type: 'code' }] }
    ])
  })

  it('maps strikethrough and underline spans', () => {
    expect(inlineHtmlToNodesFast('<s>gone</s> <u>kept</u>')).toEqual([
      { type: 'text', text: 'gone', marks: [{ type: 'strike' }] },
      { type: 'text', text: ' ' },
      { type: 'text', text: 'kept', marks: [{ type: 'underline' }] }
    ])
  })

  it('converts hard breaks', () => {
    expect(inlineHtmlToNodesFast('line one<br>line two')).toEqual([
      { type: 'text', text: 'line one' },
      { type: 'hardBreak' },
      { type: 'text', text: 'line two' }
    ])
  })

  it('decodes the escapeHtml entity set in text', () => {
    expect(inlineHtmlToNodesFast('a &amp; b &lt;c&gt; &quot;d&quot; &#39;e&#39;')).toEqual([
      { type: 'text', text: 'a & b <c> "d" \'e\'' }
    ])
  })

  it('keeps a plain link as a link mark with decoded href', () => {
    expect(inlineHtmlToNodesFast('<a href="https://example.com/?a=1&amp;b=2" target="_blank" rel="noopener noreferrer">site</a>')).toEqual([
      { type: 'text', text: 'site', marks: [{ type: 'link', attrs: { href: 'https://example.com/?a=1&b=2' } }] }
    ])
  })

  it('converts wikilink anchors to atom nodes and drops the default label', () => {
    expect(inlineHtmlToNodesFast('<a href="wikilink:Note.md" data-wikilink-target="Note.md">Note.md</a>')).toEqual([
      { type: 'wikilink', attrs: { target: 'Note.md', label: null, exists: true } }
    ])
  })

  it('keeps a custom wikilink alias as label', () => {
    expect(inlineHtmlToNodesFast('<a href="wikilink:Note.md" data-wikilink-target="Note.md">Alias</a>')).toEqual([
      { type: 'wikilink', attrs: { target: 'Note.md', label: 'Alias', exists: true } }
    ])
  })

  it('uses the heading fragment as default label for anchor-only targets', () => {
    expect(inlineHtmlToNodesFast('<a href="wikilink:%23Heading" data-wikilink-target="#Heading">Heading</a>')).toEqual([
      { type: 'wikilink', attrs: { target: '#Heading', label: null, exists: true } }
    ])
  })

  it('returns null for tags outside the subset so callers fall back to DOM', () => {
    expect(inlineHtmlToNodesFast('<span class="x">text</span>')).toBeNull()
    expect(inlineHtmlToNodesFast('<img src="a.png">')).toBeNull()
  })

  it('returns null for nested anchors, stray closers, and unclosed tags', () => {
    expect(inlineHtmlToNodesFast('<a href="a">x<a href="b">y</a></a>')).toBeNull()
    expect(inlineHtmlToNodesFast('</strong>')).toBeNull()
    expect(inlineHtmlToNodesFast('<strong>never closed')).toBeNull()
  })

  it('returns null for single-quoted attributes and unknown entities', () => {
    expect(inlineHtmlToNodesFast("<a href='https://example.com'>x</a>")).toBeNull()
    expect(inlineHtmlToNodesFast('a&nbsp;b')).toBeNull()
  })

  it('matches the DOM-based conversion through toTiptapDoc for generated inline HTML', () => {
    const html = 'See <strong>this <em>note</em></strong> and <a href="wikilink:Other.md" data-wikilink-target="Other.md">Other</a> plus `code` and a <a href="https://example.com">link</a>.'
    const doc = toTiptapDoc([{ type: 'paragraph', data: { text: html.replace('`code`', '<code class="inline-code">code</code>') } }])
    expect(doc.content?.[0]).toEqual({
      type: 'paragraph',
      content: [
        { type: 'text', text: 'See ' },
        { type: 'text', text: 'this ', marks: [{ type: 'bold' }] },
        { type: 'text', text: 'note', marks: [{ type: 'bold' }, { type: 'italic' }] },
        { type: 'text', text: ' and ' },
        { type: 'wikilink', attrs: { target: 'Other.md', label: 'Other', exists: true } },
        { type: 'text', text: ' plus ' },
        { type: 'text', text: 'code', marks: [{ type: 'code' }] },
        { type: 'text', text: ' and a ' },
        { type: 'text', text: 'link', marks: [{ type: 'link', attrs: { href: 'https://example.com' } }] },
        { type: 'text', text: '.' }
      ]
    })
  })

  it('still uses the DOM path for foreign HTML inside a paragraph', () => {
    const doc = toTiptapDoc([{ type: 'paragraph', data: { text: '<span class="hl">marked</span> text' } }])
    expect(doc.content?.[0]).toEqual({
      type: 'paragraph',
      content: [
        { type: 'text', text: 'marked' },
        { type: 'text', text: ' text' }
      ]
    })
  })
})
