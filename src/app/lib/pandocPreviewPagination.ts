/**
 * Module: pandocPreviewPagination
 *
 * Purpose:
 * - Paginate a pandoc/docx preview into fixed-height white sheets ("pages")
 *   inside the preview iframe, using the page size the Rust layer embeds as
 *   `data-page-w` / `data-page-h` on `.pandoc-preview-shell`. A Word document
 *   without explicit page breaks still shows separated pages, like in Word.
 * - `computePageSplits` is the pure, unit-tested decision function.
 *   `paginatePandocPreview` is the DOM driver; `buildPaginationScript`
 *   serializes both into the iframe srcdoc, so they must stay self-contained
 *   (no module-scope references beyond each other).
 */

export interface BlockBox {
  top: number
  height: number
}

/**
 * Returns the indices of blocks that start a new page: a block starts a new
 * page when its top edge lies at least `contentLimit` below the top of the
 * first block of the current page. A block taller than a page keeps its own
 * page (the next block then starts a new one).
 */
export function computePageSplits(blocks: BlockBox[], contentLimit: number): number[] {
  const splits: number[] = []
  if (blocks.length === 0 || contentLimit <= 0) return splits

  let pageStart = blocks[0].top
  for (let index = 1; index < blocks.length; index += 1) {
    if (blocks[index].top - pageStart >= contentLimit) {
      splits.push(index)
      pageStart = blocks[index].top
    }
  }
  return splits
}

/**
 * Slices every `.pandoc-preview` article into page-height sheets. Runs inside
 * the sandboxed preview iframe on window load (image data URIs are decoded
 * by then; their explicit width/height styles already fix layout heights).
 */
export function paginatePandocPreview(): void {
  const shell = document.querySelector('.pandoc-preview-shell')
  if (!shell) return

  const pageW = Number(shell.getAttribute('data-page-w'))
  const pageH = Number(shell.getAttribute('data-page-h'))
  if (!pageW || !pageH) return

  const articles = Array.from(shell.querySelectorAll(':scope > .pandoc-preview')) as HTMLElement[]
  for (const article of articles) {
    const style = getComputedStyle(article)
    const paddingV = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0)
    const scale = article.getBoundingClientRect().width / pageW
    const pagePxHeight = pageH * scale
    const contentLimit = pagePxHeight - paddingV
    const blocks = Array.from(article.children) as HTMLElement[]
    const splits = computePageSplits(
      blocks.map((block) => ({ top: block.offsetTop, height: block.offsetHeight })),
      contentLimit
    )

    article.style.minHeight = `${pagePxHeight}px`
    let current = article
    splits.forEach((splitIndex, splitOrdinal) => {
      const next = document.createElement('article')
      next.className = 'pandoc-preview'
      next.style.minHeight = `${pagePxHeight}px`
      current.after(next)
      const end = splitOrdinal + 1 < splits.length ? splits[splitOrdinal + 1] : blocks.length
      for (let index = splitIndex; index < end; index += 1) {
        next.appendChild(blocks[index])
      }
      current = next
    })
  }
}

/** Builds the inline script block injected into the preview iframe srcdoc. */
export function buildPaginationScript(): string {
  const closeTag = '</' + 'script>'
  return [
    '<script>',
    `var computePageSplits = ${computePageSplits.toString()};`,
    `var paginatePandocPreview = ${paginatePandocPreview.toString()};`,
    "window.addEventListener('load', paginatePandocPreview);",
    closeTag
  ].join('\n')
}
