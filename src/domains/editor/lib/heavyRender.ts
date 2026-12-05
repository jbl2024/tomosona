/**
 * Single-pass detection of render-heavy markdown constructs (Mermaid blocks,
 * wide tables). Loading a document used to scan the source several times with
 * overlapping regexes; this module computes every count in one pass so the
 * load path can decide on the loading overlay and heavy-render wait from a
 * single analysis.
 */

// Mermaid fence example: "```mermaid\nflowchart TD\nA-->B\n```"
const MERMAID_FENCE_GLOBAL_RE = /```[ \t]*mermaid\b/gi
// Table separator row example: "| --- | :-: | ---: |" (leading pipe optional)
const MARKDOWN_TABLE_SEPARATOR_RE = /^\s*\|?(?:\s*:?-{3,}:?\s*\|){1,}\s*$/gm
// Table row example: "| a | b |"
const MARKDOWN_TABLE_ROW_RE = /^\s*\|.+\|\s*$/gm

/** Result of {@link analyzeHeavyRenderMarkdown}. */
export type HeavyRenderAnalysis = {
  isHeavy: boolean
  complexityScore: number
  mermaidCount: number
  separatorCount: number
  rowCount: number
}

/**
 * Counts heavy-render constructs in one pass.
 *
 * Invariants:
 * - `isHeavy` is true when any Mermaid fence exists, or a table separator is
 *   followed by at least 6 rows (matches the historical per-load heuristics).
 * - `complexityScore` weighs Mermaid fences (x3) plus one point per 8 table
 *   rows when a separator is present; used to show the loading overlay for
 *   render-heavy docs even below the byte-size threshold.
 */
export function analyzeHeavyRenderMarkdown(source: string): HeavyRenderAnalysis {
  const mermaidCount = source.match(MERMAID_FENCE_GLOBAL_RE)?.length ?? 0
  const separatorCount = source.match(MARKDOWN_TABLE_SEPARATOR_RE)?.length ?? 0
  const rowCount = source.match(MARKDOWN_TABLE_ROW_RE)?.length ?? 0
  const tableLoadScore = separatorCount > 0 ? Math.ceil(rowCount / 8) : 0
  return {
    mermaidCount,
    separatorCount,
    rowCount,
    complexityScore: mermaidCount * 3 + tableLoadScore,
    isHeavy: mermaidCount > 0 || (separatorCount > 0 && rowCount >= 6)
  }
}
