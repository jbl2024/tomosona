import { ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useEditorLayoutMetrics } from './useEditorLayoutMetrics'

describe('useEditorLayoutMetrics', () => {
  function mountEditor() {
    const holder = document.createElement('div')
    const contentShell = document.createElement('div')
    holder.append(contentShell)
    document.body.append(holder)
    return { holder, contentShell }
  }

  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) =>
      setTimeout(() => callback(0), 16))
    vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id))
  })

  afterEach(() => {
    document.body.replaceChildren()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('cancels pending scroll work and allows scheduling again', () => {
    const onScrollSync = vi.fn()
    const metrics = useEditorLayoutMetrics({ holder: ref(null), contentShell: ref(null), onScrollSync })
    metrics.onHolderScroll()
    metrics.cancelPendingScroll()
    metrics.cancelPendingScroll()
    vi.runAllTimers()
    expect(onScrollSync).not.toHaveBeenCalled()
    metrics.onHolderScroll()
    vi.runAllTimers()
    expect(onScrollSync).toHaveBeenCalledTimes(1)
  })

  it('counts lines with CRLF and CR normalization', () => {
    const metrics = useEditorLayoutMetrics({
      holder: ref(null),
      contentShell: ref(null)
    })

    expect(metrics.countLines('a\r\nb\rc')).toBe(3)
    expect(metrics.countLines('')).toBe(0)
  })

  it('updates gutter hitbox width from holder/content geometry', () => {
    const { holder, contentShell } = mountEditor()
    contentShell.style.paddingLeft = '12px'

    vi.spyOn(holder, 'getBoundingClientRect').mockReturnValue({
      left: 10,
      top: 0,
      right: 0,
      bottom: 0,
      width: 0,
      height: 0,
      x: 10,
      y: 0,
      toJSON: () => ({})
    } as DOMRect)
    vi.spyOn(contentShell, 'getBoundingClientRect').mockReturnValue({
      left: 40,
      top: 0,
      right: 0,
      bottom: 0,
      width: 0,
      height: 0,
      x: 40,
      y: 0,
      toJSON: () => ({})
    } as DOMRect)

    const metrics = useEditorLayoutMetrics({
      holder: ref(holder),
      contentShell: ref(contentShell),
      minGutterWidth: 48,
      gutterPaddingPx: 8
    })

    metrics.updateGutterHitboxStyle()
    expect(metrics.gutterHitboxStyle.value.width).toBe('50px')
    const previousStyle = metrics.gutterHitboxStyle.value
    metrics.updateGutterHitboxStyle()
    expect(metrics.gutterHitboxStyle.value).toBe(previousStyle)
    vi.mocked(contentShell.getBoundingClientRect).mockReturnValue({ left: 48 } as DOMRect)
    metrics.updateGutterHitboxStyle()
    expect(metrics.gutterHitboxStyle.value.width).toBe('58px')
  })

  it('syncs on scroll through callback after gutter refresh', () => {
    const { holder, contentShell } = mountEditor()
    contentShell.style.paddingLeft = '4px'
    vi.spyOn(holder, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      right: 0,
      bottom: 0,
      width: 0,
      height: 0,
      x: 0,
      y: 0,
      toJSON: () => ({})
    } as DOMRect)
    vi.spyOn(contentShell, 'getBoundingClientRect').mockReturnValue({
      left: 40,
      top: 0,
      right: 0,
      bottom: 0,
      width: 0,
      height: 0,
      x: 40,
      y: 0,
      toJSON: () => ({})
    } as DOMRect)
    const onScrollSync = vi.fn()
    const metrics = useEditorLayoutMetrics({
      holder: ref(holder),
      contentShell: ref(contentShell),
      onScrollSync
    })

    metrics.onHolderScroll()
    metrics.onHolderScroll()
    expect(onScrollSync).not.toHaveBeenCalled()
    expect(holder.getBoundingClientRect).not.toHaveBeenCalled()
    vi.advanceTimersByTime(16)

    expect(holder.getBoundingClientRect).toHaveBeenCalledTimes(1)
    expect(metrics.gutterHitboxStyle.value.width).toBe('52px')
    expect(onScrollSync).toHaveBeenCalledTimes(1)
  })
})
