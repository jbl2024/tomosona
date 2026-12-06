import { describe, expect, it, vi, afterEach } from 'vitest'
import { createWorkspaceMutationScheduler } from './workspaceMutationScheduler'

describe('createWorkspaceMutationScheduler', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('runs deferred tasks in order after yielding', async () => {
    const calls: string[] = []
    const scheduler = createWorkspaceMutationScheduler({
      yieldToBrowser: async () => {
        calls.push('yield')
      }
    })

    const first = scheduler.schedule(async () => {
      calls.push('task-1')
    })
    const second = scheduler.schedule(async () => {
      calls.push('task-2')
    })

    await Promise.all([first, second])

    expect(calls).toEqual(['yield', 'task-1', 'yield', 'task-2'])
  })

  it('logs a warning when a task fails and still runs the next task', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const calls: string[] = []
    const scheduler = createWorkspaceMutationScheduler({
      yieldToBrowser: async () => {}
    })

    const failing = scheduler.schedule(async () => {
      calls.push('task-1')
      throw new Error('boom')
    })
    const next = scheduler.schedule(async () => {
      calls.push('task-2')
    })

    // The failing task rejects for its caller, but the queue absorbs it.
    await expect(failing).rejects.toThrow('boom')
    await next

    expect(calls).toEqual(['task-1', 'task-2'])
    expect(warnSpy).toHaveBeenCalledWith('[mutation-scheduler] task failed', expect.any(Error))
  })
})
