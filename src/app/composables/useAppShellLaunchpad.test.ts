import { effectScope, nextTick, ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { useAppShellLaunchpad, type UseAppShellLaunchpadOptions } from './useAppShellLaunchpad'

describe('launchpad metadata during startup', () => {
  it('waits for the listing, bounds reads and cancels remaining batches on workspace change', async () => {
    const scope = effectScope()
    const workingFolderPath = ref('/a')
    const allWorkspaceFiles = ref(Array.from({ length: 20 }, (_, i) => `/a/${i}.md`))
    const loadingAllFiles = ref(true)
    let release!: () => void
    const blocked = new Promise<void>((resolve) => { release = resolve })
    const readFileMetadata = vi.fn(async (path: string) => {
      if (path.startsWith('/a/')) await blocked
      return { updated_at_ms: 1 }
    })
    const identity = (path: string) => path
    const launchpad = scope.run(() => useAppShellLaunchpad({
      workingFolderPath, allWorkspaceFiles, loadingAllFiles, readFileMetadata,
      hasWorkspace: ref(true), readRecentWorkspaces: () => [], readRecentNotes: () => [],
      normalizePathKey: identity, toRelativePath: identity, noteTitleFromPath: identity,
      formatRelativeTime: () => ''
    } as unknown as UseAppShellLaunchpadOptions))!
    try {
      expect(readFileMetadata).not.toHaveBeenCalled()
      loadingAllFiles.value = false
      await nextTick()
      expect(readFileMetadata).toHaveBeenCalledTimes(8)
      workingFolderPath.value = '/b'
      allWorkspaceFiles.value = ['/b/new.md']
      await vi.waitFor(() => expect(launchpad.recentUpdatedNotes.value[0]?.path).toBe('/b/new.md'))
      release()
      await blocked
      await new Promise((resolve) => setTimeout(resolve, 0))
      expect(readFileMetadata).toHaveBeenCalledTimes(9)
      expect(launchpad.recentUpdatedNotes.value.map((row) => row.path)).toEqual(['/b/new.md'])
    } finally {
      release()
      scope.stop()
    }
  })
})
