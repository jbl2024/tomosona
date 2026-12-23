import { nextTick, ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { useAppShellTerminal } from './useAppShellTerminal'

describe('useAppShellTerminal', () => {
  it('requires a workspace before opening or focusing the panel', async () => {
    const options = { hasWorkspace: ref(false), notifyInfo: vi.fn(), focusPanel: vi.fn() }
    const terminal = useAppShellTerminal(options)
    expect(terminal.openIntegratedTerminal()).toBe(false)
    await nextTick()
    expect(terminal.terminalVisible.value).toBe(false)
    expect(options.notifyInfo).toHaveBeenCalledWith('Open a workspace before starting the terminal.')
    expect(options.focusPanel).not.toHaveBeenCalled()
  })

  it('owns visibility and defers focus until the panel can render', async () => {
    const options = { hasWorkspace: ref(true), notifyInfo: vi.fn(), focusPanel: vi.fn() }
    const terminal = useAppShellTerminal(options)
    expect(terminal.openIntegratedTerminal()).toBe(true)
    expect(terminal.terminalVisible.value).toBe(true)
    expect(options.focusPanel).not.toHaveBeenCalled()
    await nextTick()
    expect(options.focusPanel).toHaveBeenCalledOnce()
    terminal.closeIntegratedTerminal()
    expect(terminal.terminalVisible.value).toBe(false)
    expect(options.notifyInfo).not.toHaveBeenCalled()
  })
})
