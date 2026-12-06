import { describe, expect, it } from 'vitest'
import { buildPaginationScript, computePageSplits } from './pandocPreviewPagination'

describe('computePageSplits', () => {
  it('returns no split when there are no blocks or the limit is not positive', () => {
    expect(computePageSplits([], 900)).toEqual([])
    expect(computePageSplits([{ top: 48, height: 100 }], 0)).toEqual([])
    expect(computePageSplits([{ top: 48, height: 100 }], -5)).toEqual([])
  })

  it('returns no split when everything fits on one page', () => {
    const blocks = [
      { top: 48, height: 100 },
      { top: 200, height: 300 },
      { top: 500, height: 400 }
    ]
    expect(computePageSplits(blocks, 939)).toEqual([])
  })

  it('starts a new page when a block top reaches the content limit', () => {
    const blocks = [
      { top: 48, height: 100 },
      { top: 200, height: 300 },
      { top: 500, height: 400 },
      { top: 990, height: 100 },
      { top: 1500, height: 100 }
    ]
    // limit 939 from page start 48: block at 990 overflows (990 - 48 = 942 >= 939)
    expect(computePageSplits(blocks, 939)).toEqual([3])
  })

  it('gives a block taller than a page its own page', () => {
    const blocks = [
      { top: 48, height: 100 },
      { top: 200, height: 100 },
      { top: 2000, height: 5000 },
      { top: 7100, height: 100 }
    ]
    expect(computePageSplits(blocks, 939)).toEqual([2, 3])
  })

  it('splits into multiple pages and resets the limit after each split', () => {
    const blocks = [
      { top: 48, height: 100 },
      { top: 1000, height: 100 },
      { top: 2000, height: 100 },
      { top: 3000, height: 100 }
    ]
    expect(computePageSplits(blocks, 939)).toEqual([1, 2, 3])
  })
})

describe('buildPaginationScript', () => {
  it('serializes a self-contained paginator reading the page metrics from the shell', () => {
    const script = buildPaginationScript()

    expect(script).toContain('<script>')
    expect(script).toContain('data-page-w')
    expect(script).toContain('data-page-h')
    expect(script).toContain('paginatePandocPreview')
    expect(script).toContain('computePageSplits')
    // the block must be properly closed for srcdoc injection
    expect(script.trim().endsWith('</script>')).toBe(true)
    // no literal closing tag inside the script body (would terminate it early)
    expect(script.slice(0, script.indexOf('</script>'))).not.toContain('</script>')
  })
})
