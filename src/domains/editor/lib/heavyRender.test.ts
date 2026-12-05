import { describe, expect, it } from 'vitest'
import { analyzeHeavyRenderMarkdown } from './heavyRender'

describe('analyzeHeavyRenderMarkdown', () => {
  it('reports plain markdown as light with a zero score', () => {
    const analysis = analyzeHeavyRenderMarkdown('# Title\n\nSome text.\n\n- a\n- b\n')
    expect(analysis).toEqual({
      isHeavy: false,
      complexityScore: 0,
      mermaidCount: 0,
      separatorCount: 0,
      rowCount: 0
    })
  })

  it('detects a mermaid fence case-insensitively and weights it x3', () => {
    const analysis = analyzeHeavyRenderMarkdown('```Mermaid\nflowchart TD\nA-->B\n```\n')
    expect(analysis.isHeavy).toBe(true)
    expect(analysis.mermaidCount).toBe(1)
    expect(analysis.complexityScore).toBe(3)
  })

  it('counts multiple mermaid fences in one source', () => {
    const source = '```mermaid\nA-->B\n```\ntext\n```mermaid\nC-->D\n```\n'
    const analysis = analyzeHeavyRenderMarkdown(source)
    expect(analysis.mermaidCount).toBe(2)
    expect(analysis.complexityScore).toBe(6)
  })

  it('treats a table with 6+ rows as heavy and scores one point per 8 rows', () => {
    const rows = Array.from({ length: 16 }, (_, i) => `| c${i} | d${i} |`).join('\n')
    const source = `| h1 | h2 |\n| --- | --- |\n${rows}\n`
    const analysis = analyzeHeavyRenderMarkdown(source)
    expect(analysis.isHeavy).toBe(true)
    expect(analysis.separatorCount).toBe(1)
    // Header and separator rows also match the row pattern.
    expect(analysis.rowCount).toBe(18)
    expect(analysis.complexityScore).toBe(Math.ceil(18 / 8))
  })

  it('does not flag a small table as heavy', () => {
    const source = '| h1 | h2 |\n| --- | --- |\n| a | b |\n| c | d |\n'
    const analysis = analyzeHeavyRenderMarkdown(source)
    expect(analysis.isHeavy).toBe(false)
    expect(analysis.separatorCount).toBe(1)
    expect(analysis.complexityScore).toBe(1)
  })

  it('accepts a separator without a leading pipe but requires a trailing pipe', () => {
    const withTrailingPipe = analyzeHeavyRenderMarkdown('--- | --- |\n| 1 | 2 |\n')
    expect(withTrailingPipe.separatorCount).toBe(1)
    const withoutTrailingPipe = analyzeHeavyRenderMarkdown('a | b\n--- | ---\n| 1 | 2 |\n')
    expect(withoutTrailingPipe.separatorCount).toBe(0)
    expect(withoutTrailingPipe.rowCount).toBe(1)
  })

  it('returns zeros for an empty document', () => {
    expect(analyzeHeavyRenderMarkdown('')).toEqual({
      isHeavy: false,
      complexityScore: 0,
      mermaidCount: 0,
      separatorCount: 0,
      rowCount: 0
    })
  })
})
