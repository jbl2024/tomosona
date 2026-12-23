/**
 * Module: workspaceMutationScheduler
 *
 * Owns deferred follow-up work for workspace path mutations so immediate UI
 * patches can finish before non-critical refreshes run.
 */

export type WorkspaceMutationScheduler = {
  schedule: <T>(task: () => Promise<T> | T) => Promise<T>
}

type CreateWorkspaceMutationSchedulerOptions = {
  yieldToBrowser?: () => Promise<void>
}

/**
 * Creates a sequential deferred-task scheduler for post-mutation follow-up
 * work. Each task runs after one browser-yield so rename/move feedback can
 * paint before derived refreshes start.
 */
export function createWorkspaceMutationScheduler(
  options: CreateWorkspaceMutationSchedulerOptions = {}
): WorkspaceMutationScheduler {
  const yieldToBrowser = options.yieldToBrowser ?? (() => new Promise<void>((resolve) => {
    setTimeout(resolve, 0)
  }))

  let queue = Promise.resolve()

  function schedule<T>(task: () => Promise<T> | T): Promise<T> {
    const run = queue.then(async () => {
      await yieldToBrowser()
      return await task()
    })
    // Absorb the failure here so the next task still runs, but log it first.
    queue = run.then(() => undefined, (err) => { console.warn('[mutation-scheduler] task failed', err) })
    return run
  }

  return { schedule }
}
