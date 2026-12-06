/**
 * requestAnimationFrame with a setTimeout fallback for environments where rAF is unavailable.
 *
 * Returns the rAF handle (number) in browsers, or the timeout handle in the fallback path.
 */
export function requestRaf(callback: FrameRequestCallback): number {
  if (typeof requestAnimationFrame === 'function') return requestAnimationFrame(callback)
  return window.setTimeout(() => callback(performance.now()), 16)
}
