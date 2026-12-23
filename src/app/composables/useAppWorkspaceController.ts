import { ref, type Ref } from 'vue'
import type { FileMetadata, WorkspaceFsChange } from '../../shared/api/apiTypes'
import { toWorkspaceRelativePath } from '../../domains/explorer/lib/workspacePaths'

/**
 * Module: useAppWorkspaceController
 *
 * Purpose:
 * - Own workspace-scoped shell state such as the workspace file list and active
 *   file metadata.
 * - Centralize workspace lifecycle helpers that are independent from view-level
 *   navigation concerns.
 */

/**
 * Shell state and persistence owned by the workspace controller.
 *
 * Ports group coherent dependencies so this composable reads like workspace
 * orchestration instead of a flat list of unrelated callbacks.
 */
export type AppWorkspaceShellPort = {
  workingFolderPath: Readonly<Ref<string>>
  hasWorkspace: Readonly<Ref<boolean>>
  activeFilePath: Readonly<Ref<string>>
  indexingState: Ref<'idle' | 'indexing' | 'indexed' | 'out_of_sync'>
  errorMessage: Ref<string>
  selectedCount: Ref<number>
  storageKey: string
  setWorkspacePath: (path: string) => void
  clearWorkspacePath: () => void
  resetIndexingState: () => void
}

/** Filesystem and persistence operations required by the workspace controller. */
export type AppWorkspaceFsPort = {
  setWorkingFolder: (path: string) => Promise<string>
  clearWorkingFolder: () => Promise<void>
  initDb: () => Promise<void>
  readFileMetadata: (path: string) => Promise<FileMetadata>
  pathExists: (path: string) => Promise<boolean>
  listMarkdownFiles: () => Promise<string[]>
  listWorkspaceFiles: () => Promise<string[]>
  createEntry: (parentPath: string, name: string, kind: 'file' | 'folder', conflict: 'fail' | 'rename') => Promise<string>
  writeTextFile: (path: string, content: string) => Promise<void>
}

/** Markdown-specific logic and schema helpers used by workspace flows. */
export type AppWorkspaceDocumentPort = {
  readPropertyTypeSchema: () => Promise<Record<string, string>>
  writePropertyTypeSchema: (schema: Record<string, string>) => Promise<void>
  normalizePath: (path: string) => string
  normalizePathKey: (path: string) => string
  isMarkdownPath: (path: string) => boolean
  isIsoDate: (value: string) => boolean
  dailyNotePath: (root: string, date: string) => string
}

/** Optional side effects triggered by workspace changes. */
export type AppWorkspaceEffectsPort = {
  enqueueMarkdownReindex?: (path: string) => void
  removeMarkdownFromIndexInBackground?: (path: string) => void
}

/** Declares the cohesive ports required by the workspace controller. */
export type UseAppWorkspaceControllerOptions = {
  workspaceShellPort: AppWorkspaceShellPort
  workspaceFsPort: AppWorkspaceFsPort
  workspaceDocumentPort: AppWorkspaceDocumentPort
  workspaceEffectsPort?: AppWorkspaceEffectsPort
}

/**
 * Owns workspace-scoped shell state and filesystem-derived helpers that should
 * not stay inline in `App.vue`.
 */
export function useAppWorkspaceController(options: UseAppWorkspaceControllerOptions) {
  const {
    workspaceShellPort,
    workspaceFsPort,
    workspaceDocumentPort,
    workspaceEffectsPort
  } = options
  const allWorkspaceFiles = ref<string[]>([])
  const loadingAllFiles = ref(false)
  const activeFileMetadata = ref<FileMetadata | null>(null)
  let activeFileMetadataRequestToken = 0
  type FileChange = (paths: string[]) => string[]
  let listing: { done: Promise<void>; changes: FileChange[] } | null = null

  /** Converts an absolute workspace path into a path relative to the current workspace root. */
  function toRelativePath(path: string): string {
    return toWorkspaceRelativePath(workspaceShellPort.workingFolderPath.value, path)
  }

  /** Clears workspace-scoped derived state when the active workspace changes or closes. */
  function resetWorkspaceState() {
    listing = null
    activeFileMetadataRequestToken++
    allWorkspaceFiles.value = []
    loadingAllFiles.value = false
    activeFileMetadata.value = null
  }

  // Watcher events and local saves can arrive before the initial snapshot.
  // Replay only the path changes, never their indexing or persistence effects.
  function changeFiles(change: FileChange) {
    listing?.changes.push(change)
    allWorkspaceFiles.value = change(allWorkspaceFiles.value)
  }

  function upsertWorkspaceFilePath(path: string) {
    const normalized = workspaceDocumentPort.normalizePathKey(path)
    changeFiles((paths) => paths.some((item) => workspaceDocumentPort.normalizePathKey(item) === normalized)
      ? paths
      : [...paths, path].sort((left, right) => left.localeCompare(right)))
  }

  function removeWorkspaceFilePath(path: string) {
    const normalized = workspaceDocumentPort.normalizePathKey(path)
    const normalizedPrefix = `${normalized}/`
    changeFiles((paths) => paths.filter((item) => {
      const candidate = workspaceDocumentPort.normalizePathKey(item)
      return candidate !== normalized && !candidate.startsWith(normalizedPrefix)
    }))
  }

  function replaceWorkspaceFilePath(oldPath: string, newPath: string) {
    if (!oldPath || !newPath) return
    const oldNormalized = workspaceDocumentPort.normalizePath(oldPath)
    const newNormalized = workspaceDocumentPort.normalizePath(newPath)
    const oldKey = oldNormalized.toLowerCase()
    const newKey = newNormalized.toLowerCase()
    if (oldKey === newKey) return

    changeFiles((paths) => {
      const next = paths.map((entry) => {
        const entryNormalized = workspaceDocumentPort.normalizePath(entry)
        const entryKey = entryNormalized.toLowerCase()
        if (entryKey === oldKey || entryKey.startsWith(`${oldKey}/`)) {
          return `${newNormalized}${entryNormalized.slice(oldNormalized.length)}`
        }
        return entry
      })
      return Array.from(new Set(next)).sort((left, right) => left.localeCompare(right))
    })
  }

  /** Refreshes active-file metadata while discarding stale responses from older requests. */
  async function refreshActiveFileMetadata(path: string | null = workspaceShellPort.activeFilePath.value) {
    const targetPath = path?.trim() || ''
    const requestToken = ++activeFileMetadataRequestToken
    if (!targetPath) {
      activeFileMetadata.value = null
      return
    }
    try {
      const next = await workspaceFsPort.readFileMetadata(targetPath)
      if (requestToken === activeFileMetadataRequestToken && workspaceShellPort.activeFilePath.value === targetPath) {
        activeFileMetadata.value = next
      }
    } catch {
      if (requestToken === activeFileMetadataRequestToken && workspaceShellPort.activeFilePath.value === targetPath) {
        activeFileMetadata.value = null
      }
    }
  }

  /** Ensures every parent directory of a target file exists before writing it. */
  async function ensureParentFolders(filePath: string) {
    const root = workspaceShellPort.workingFolderPath.value
    if (!root) throw new Error('Working folder is not set.')

    const relative = toRelativePath(filePath)
    const parts = relative.split('/').filter(Boolean)
    if (parts.length <= 1) return

    let current = root
    for (const segment of parts.slice(0, -1)) {
      const next = `${current}/${segment}`
      const exists = await workspaceFsPort.pathExists(next)
      if (!exists) {
        await workspaceFsPort.createEntry(current, segment, 'folder', 'fail')
      }
      current = next
    }
  }

  /**
   * Caches every workspace file path for shell features. The backend walks the
   * tree recursively in one call (applying the same ignore rules as the
   * explorer), so this is a single IPC instead of one per directory.
   */
  function loadAllFiles(): Promise<void> {
    const root = workspaceShellPort.workingFolderPath.value
    if (!root) return Promise.resolve()
    if (listing) return listing.done

    const changes: FileChange[] = []
    const current = () => listing?.changes === changes && workspaceShellPort.workingFolderPath.value === root
    const done = workspaceFsPort.listWorkspaceFiles().then((files) => {
      if (!current()) return
      const sorted = files.sort((left, right) => left.localeCompare(right))
      allWorkspaceFiles.value = changes.reduce((paths, change) => change(paths), sorted)
    }).catch((err) => {
      if (current()) workspaceShellPort.errorMessage.value = err instanceof Error ? err.message : 'Could not load file list.'
    }).finally(() => {
      if (listing?.changes !== changes) return
      listing = null
      loadingAllFiles.value = false
    })
    listing = { done, changes }
    loadingAllFiles.value = true
    return done
  }

  /** Opens or creates a daily note, then defers the actual tab navigation to the caller. */
  async function openDailyNote(date: string, openPath: (path: string) => Promise<boolean>) {
    const root = workspaceShellPort.workingFolderPath.value
    if (!root) {
      workspaceShellPort.errorMessage.value = 'Working folder is not set.'
      return false
    }
    if (!workspaceDocumentPort.isIsoDate(date)) {
      workspaceShellPort.errorMessage.value = 'Invalid date format. Use YYYY-MM-DD.'
      return false
    }

    const path = workspaceDocumentPort.dailyNotePath(root, date)
    let exists = false
    try {
      exists = await workspaceFsPort.pathExists(path)
    } catch {
      exists = false
    }

    if (!exists) {
      await ensureParentFolders(path)
      await workspaceFsPort.writeTextFile(path, '')
      upsertWorkspaceFilePath(path)
    }

    return await openPath(path)
  }

  /** Loads markdown-only wikilink targets used by wikilink resolution and completion. */
  async function loadWikilinkTargets(): Promise<string[]> {
    if (!workspaceShellPort.workingFolderPath.value) return []
    try {
      return await workspaceFsPort.listMarkdownFiles()
    } catch (err) {
      workspaceShellPort.errorMessage.value = err instanceof Error ? err.message : 'Could not load wikilink targets.'
      return []
    }
  }

  /** Reads the persisted property schema for the current workspace. */
  async function loadPropertyTypeSchema(): Promise<Record<string, string>> {
    if (!workspaceShellPort.workingFolderPath.value) return {}
    try {
      return await workspaceDocumentPort.readPropertyTypeSchema()
    } catch (err) {
      workspaceShellPort.errorMessage.value = err instanceof Error ? err.message : 'Could not load property types.'
      return {}
    }
  }

  /** Persists the property schema for the current workspace when one is open. */
  async function savePropertyTypeSchema(schema: Record<string, string>): Promise<void> {
    if (!workspaceShellPort.workingFolderPath.value) return
    await workspaceDocumentPort.writePropertyTypeSchema(schema)
  }

  /** Applies external filesystem watcher events to the cached workspace file list and related shell state. */
  function applyWorkspaceFsChanges(changes: WorkspaceFsChange[]) {
    if (!changes.length) return
    const activePath = workspaceShellPort.activeFilePath.value
    const activePathKey = activePath ? workspaceDocumentPort.normalizePathKey(activePath) : ''
    let shouldRefreshActiveMetadata = false

    for (const change of changes) {
      if (change.kind === 'removed' && change.path) {
        removeWorkspaceFilePath(change.path)
        if (workspaceDocumentPort.isMarkdownPath(change.path)) {
          workspaceEffectsPort?.removeMarkdownFromIndexInBackground?.(change.path)
        }
        if (activePathKey && workspaceDocumentPort.normalizePathKey(change.path) === activePathKey) {
          activeFileMetadata.value = null
        }
        continue
      }

      if (change.kind === 'renamed') {
        if (change.old_path && change.new_path) {
          replaceWorkspaceFilePath(change.old_path, change.new_path)
          if (workspaceDocumentPort.isMarkdownPath(change.old_path) || workspaceDocumentPort.isMarkdownPath(change.new_path)) {
            if (workspaceDocumentPort.isMarkdownPath(change.old_path)) {
              workspaceEffectsPort?.removeMarkdownFromIndexInBackground?.(change.old_path)
            }
            if (workspaceDocumentPort.isMarkdownPath(change.new_path)) {
              workspaceEffectsPort?.enqueueMarkdownReindex?.(change.new_path)
            }
          }
        } else if (change.old_path) {
          removeWorkspaceFilePath(change.old_path)
          if (workspaceDocumentPort.isMarkdownPath(change.old_path)) {
            workspaceEffectsPort?.removeMarkdownFromIndexInBackground?.(change.old_path)
          }
        } else if (!change.is_dir && change.new_path) {
          upsertWorkspaceFilePath(change.new_path)
          if (workspaceDocumentPort.isMarkdownPath(change.new_path)) {
            workspaceEffectsPort?.enqueueMarkdownReindex?.(change.new_path)
          }
        }

        if (
          activePathKey &&
          ((change.old_path && workspaceDocumentPort.normalizePathKey(change.old_path) === activePathKey) ||
            (change.new_path && workspaceDocumentPort.normalizePathKey(change.new_path) === activePathKey))
        ) {
          shouldRefreshActiveMetadata = true
        }
        continue
      }

      if ((change.kind === 'created' || change.kind === 'modified') && !change.is_dir && change.path) {
        upsertWorkspaceFilePath(change.path)
        if (workspaceDocumentPort.isMarkdownPath(change.path)) {
          workspaceEffectsPort?.enqueueMarkdownReindex?.(change.path)
        }
        if (activePathKey && workspaceDocumentPort.normalizePathKey(change.path) === activePathKey) {
          shouldRefreshActiveMetadata = true
        }
      }
    }

    if (shouldRefreshActiveMetadata && activePath) {
      void refreshActiveFileMetadata(activePath)
    }
  }

  /** Closes the current workspace and clears persisted shell state tied to it. */
  async function closeWorkspace() {
    if (!workspaceShellPort.hasWorkspace.value) return
    workspaceShellPort.resetIndexingState()
    resetWorkspaceState()
    workspaceShellPort.selectedCount.value = 0
    workspaceShellPort.clearWorkspacePath()
    try {
      await workspaceFsPort.clearWorkingFolder()
    } catch (err) {
      workspaceShellPort.errorMessage.value = err instanceof Error ? err.message : 'Could not close workspace.'
    }
    window.localStorage.removeItem(workspaceShellPort.storageKey)
    workspaceShellPort.indexingState.value = 'indexed'
  }

  /** Opens a workspace, initializes persisted services, and resets workspace-scoped shell caches. */
  async function loadWorkingFolder(path: string): Promise<string | null> {
    try {
      workspaceShellPort.resetIndexingState()
      const canonical = await workspaceFsPort.setWorkingFolder(path)
      workspaceShellPort.setWorkspacePath(canonical)
      workspaceShellPort.indexingState.value = 'indexing'
      resetWorkspaceState()
      // Only consumers of the complete file list need to wait for the walk.
      void loadAllFiles()
      await workspaceFsPort.initDb()
      window.localStorage.setItem(workspaceShellPort.storageKey, canonical)
      return canonical
    } catch (err) {
      workspaceShellPort.clearWorkspacePath()
      resetWorkspaceState()
      window.localStorage.removeItem(workspaceShellPort.storageKey)
      workspaceShellPort.errorMessage.value = err instanceof Error ? err.message : 'Could not open working folder.'
      return null
    } finally {
      if (workspaceShellPort.hasWorkspace.value) {
        workspaceShellPort.indexingState.value = 'indexed'
      }
    }
  }

  return {
    allWorkspaceFiles,
    loadingAllFiles,
    activeFileMetadata,
    toRelativePath,
    resetWorkspaceState,
    upsertWorkspaceFilePath,
    removeWorkspaceFilePath,
    replaceWorkspaceFilePath,
    refreshActiveFileMetadata,
    ensureParentFolders,
    loadAllFiles,
    openDailyNote,
    loadWikilinkTargets,
    loadPropertyTypeSchema,
    savePropertyTypeSchema,
    applyWorkspaceFsChanges,
    closeWorkspace,
    loadWorkingFolder
  }
}
