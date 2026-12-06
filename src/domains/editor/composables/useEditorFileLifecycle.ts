import { nextTick, type Ref } from 'vue'
import type { Editor } from '@tiptap/vue-3'
import { EditorState, Selection } from '@tiptap/pm/state'
import type { EditorBlock } from '../lib/markdownBlocks'
import { editorDataToMarkdown, markdownToEditorData } from '../lib/markdownBlocks'
import { composeMarkdownDocument, serializeFrontmatter, type FrontmatterEnvelope } from '../lib/frontmatter'
import { takeDocumentViewHandoff } from '../lib/documentViewHandoff'
import { cacheDocument, getCachedDocument } from '../lib/documentCache'
import { restoreScrollWithAnchor } from '../lib/scrollAnchor'
import { composeTitleHeading, matchTitleHeading, stripTitleHeading } from '../lib/noteTitleHeading'
import { toTiptapDoc } from '../lib/tiptap/editorBlocksToTiptapDoc'
import { analyzeHeavyRenderMarkdown } from '../lib/heavyRender'
import type { DocumentSession } from './useDocumentEditorSessions'
import type { ReadNoteSnapshotResult, SaveNoteResult } from '../../../shared/api/apiTypes'

/**
 * Adapter contract for waiting on async heavy node rendering (for example Mermaid node views).
 *
 * Failure behavior:
 * - Resolves `false` when the wait times out; callers should continue deterministic load completion.
 */
export type WaitForHeavyRenderIdle = (options?: { timeoutMs?: number; settleMs?: number; sinceSeq?: number }) => Promise<boolean>
export type HasPendingHeavyRender = (options?: { sinceSeq?: number }) => boolean
export type CaptureHeavyRenderEpoch = () => number

function logEditorSync(event: string, detail: Record<string, unknown>) {
  console.info('[editor-sync]', event, detail)
}

/**
 * Applies a caret captured before the document moved from another pane.
 *
 * Positions are clamped into the loaded doc, so a file that changed between
 * capture and restore can never produce an out-of-range selection.
 */
function applyHandoffCaret(editor: Editor, caret: NonNullable<DocumentSession['caret']>) {
  const size = editor.state.doc.content.size
  if (size <= 0) return
  const from = Math.min(Math.max(caret.from, 1), size)
  const to = Math.min(Math.max(caret.to, from), size)
  editor.commands.setTextSelection({ from, to })
}

/**
 * Mutable loading-overlay refs controlled by file load orchestration.
 *
 * Invariant:
 * - These refs are always reset in `finally` after `loadCurrentFile` unless a newer request
 *   supersedes the current one and exits early through request-id guards.
 */
export type EditorLoadUiState = {
  isLoadingLargeDocument: Ref<boolean>
  loadStageLabel: Ref<string>
  loadProgressPercent: Ref<number>
  loadProgressIndeterminate: Ref<boolean>
  loadDocumentStats: Ref<{ chars: number; lines: number } | null>
}

/**
 * Session/runtime ownership callbacks used by file lifecycle orchestration.
 */
export type EditorFileLifecycleSessionPort = {
  currentPath: Ref<string>
  holder: Ref<HTMLDivElement | null>
  getEditor: () => Editor | null
  getSession: (path: string) => DocumentSession | null
  ensureSession: (path: string) => DocumentSession
  renameSessionPath: (from: string, to: string) => void
  moveLifecyclePathState: (from: string, to: string) => void
  setSuppressOnChange: (value: boolean) => void
  setDirty: (path: string, dirty: boolean) => void
  setSaving: (path: string, saving: boolean) => void
  setSaveError: (path: string, message: string) => void
}

/**
 * Document parsing/serialization and title/frontmatter callbacks.
 */
export type EditorFileLifecycleDocumentPort = {
  ensurePropertySchemaLoaded: () => Promise<void>
  parseAndStoreFrontmatter: (path: string, sourceMarkdown: string) => void
  frontmatterByPath: Ref<Record<string, FrontmatterEnvelope>>
  propertyEditorMode: Ref<'structured' | 'raw'>
  rawYamlByPath: Ref<Record<string, string>>
 serializableFrontmatterFields: (fields: FrontmatterEnvelope['fields']) => FrontmatterEnvelope['fields']
  moveFrontmatterPathState: (from: string, to: string) => void
  countLines: (input: string) => number
  noteTitleFromPath: (path: string) => string
  getCurrentTitle: (path: string) => string
  syncLoadedTitle: (path: string, title: string) => void
  commitTitle: (path: string) => string
  moveTitlePathState: (from: string, to: string) => void
  getHiddenHeading: (path: string) => string | null
  setHiddenHeading: (path: string, text: string) => void
  clearHiddenHeading: (path: string) => void
  /** Converts an immutable block snapshot, optionally reusing cached conversions. */
  serializeBlocksMarkdown?: (blocks: EditorBlock[]) => string
  serializeCurrentDocBlocks: () => EditorBlock[]
  serializeDocBlocksForPath: (path: string) => EditorBlock[]
  renderBlocks: (blocks: EditorBlock[]) => Promise<void>
}

/**
 * Host UI side effects and emits coordinated during load/save flows.
 */
export type EditorFileLifecycleUiPort = {
  clearAutosaveTimer: () => void
  clearOutlineTimer: (path: string) => void
  emitOutlineSoon: (path: string) => void
  emitPathRenamed: (payload: { from: string; to: string; manual: boolean }) => void
  resetTransientUiState: () => void
  updateGutterHitboxStyle: () => void
  syncWikilinkUiFromPluginState: () => void
  ui: EditorLoadUiState
  largeDocThreshold: number
}

/**
 * Read/write IO adapters for markdown documents.
 */
export type EditorFileLifecycleIoPort = {
  openFile?: (path: string) => Promise<string>
  saveFile?: (path: string, text: string, options: { explicit: boolean }) => Promise<{ persisted: boolean }>
  readNoteSnapshot?: (path: string) => Promise<ReadNoteSnapshotResult>
  saveNoteBuffer?: (path: string, text: string, options: { explicit: boolean; expectedBaseVersion: DocumentSession['baseVersion']; force?: boolean }) => Promise<SaveNoteResult>
  renameFileFromTitle: (path: string, title: string) => Promise<{ path: string; title: string }>
}

/**
 * Request-token guard adapter.
 */
export type EditorFileLifecycleRequestPort = {
  isCurrentRequest: (requestId: number) => boolean
}

/**
 * Runtime dependencies required by {@link useEditorFileLifecycle}.
 *
 * Boundary:
 * - This composable delegates host ownership through grouped ports.
 * - Grouped ports keep the top-level contract stable and reviewable.
 */
export type UseEditorFileLifecycleOptions = {
  sessionPort: EditorFileLifecycleSessionPort
  documentPort: EditorFileLifecycleDocumentPort
  uiPort: EditorFileLifecycleUiPort
  ioPort: EditorFileLifecycleIoPort
  requestPort: EditorFileLifecycleRequestPort
  isSourceMode?: (path: string) => boolean
  /**
   * Optional hook that waits for async heavy node rendering to settle.
   */
  waitForHeavyRenderIdle?: WaitForHeavyRenderIdle
  /**
   * Optional hook that reports whether heavy async rendering is currently in-flight.
   */
  hasPendingHeavyRender?: HasPendingHeavyRender
  /**
   * Optional hook that snapshots the current heavy-render sequence before content mount.
   */
  captureHeavyRenderEpoch?: CaptureHeavyRenderEpoch
  /**
   * Minimum overlay visibility once large-document loading is shown.
   *
   * Why/invariant:
   * - Fast machines can complete parse/render inside one frame; enforcing a short
   *   minimum prevents imperceptible flash and keeps loading feedback discoverable.
   */
  minLargeDocOverlayVisibleMs?: number
  /**
   * Delay before the loading overlay may appear at all. Loads that finish
   * within this window (default 2s) never flash the overlay; once it appears,
   * `minLargeDocOverlayVisibleMs` still applies.
   */
  largeDocOverlayDelayMs?: number
  /**
   * Timeout for optional heavy-render idle wait.
   */
  heavyRenderIdleTimeoutMs?: number
  /**
   * Settle window for optional heavy-render idle wait.
   */
  heavyRenderIdleSettleMs?: number
  /**
   * Delay before escalating to full loading overlay when runtime heavy rendering remains pending.
   */
  heavyOverlayDelayMs?: number
  /**
   * Minimum heavy-render complexity score that triggers loading overlay regardless of file size.
   */
  heavyRenderComplexityThreshold?: number
}

/**
 * useEditorFileLifecycle
 *
 * Purpose:
 * - Own file load/save orchestration for per-path editor sessions.
 *
 * Responsibilities:
 * - Guard async operations with request-token checks.
 * - Apply frontmatter + markdown conversions for load/save.
 * - Coordinate transient UI reset, loading overlay state, and status updates.
 *
 * Boundaries:
 * - Does not define editor schema/interaction behavior.
 * - Consumes grouped ports for path/session state ownership.
 *
 * Side effects:
 * - Reads/writes session state through injected callbacks.
 * - Performs filesystem IO via `openFile` and `saveFile`.
 * - Emits path rename + outline refresh via injected callbacks.
 */
export function useEditorFileLifecycle(options: UseEditorFileLifecycleOptions) {
  const { sessionPort, documentPort, uiPort, ioPort, requestPort } = options
  const minLargeDocOverlayVisibleMs = options.minLargeDocOverlayVisibleMs ?? 220
  const largeDocOverlayDelayMs = options.largeDocOverlayDelayMs ?? 2_000
  const heavyRenderIdleTimeoutMs = options.heavyRenderIdleTimeoutMs ?? 1_200
  const heavyRenderIdleSettleMs = options.heavyRenderIdleSettleMs ?? 48
  const heavyOverlayDelayMs = options.heavyOverlayDelayMs ?? 160
  const heavyRenderComplexityThreshold = options.heavyRenderComplexityThreshold ?? 4
  const serializeBlocksMarkdown = documentPort.serializeBlocksMarkdown
    ?? ((blocks: EditorBlock[]) => editorDataToMarkdown({ blocks }))
  const pendingManualSavePaths = new Set<string>()

  async function readSnapshot(path: string): Promise<ReadNoteSnapshotResult> {
    if (ioPort.readNoteSnapshot) {
      return await ioPort.readNoteSnapshot(path)
    }
    return {
      path,
      content: await ioPort.openFile!(path),
      version: null
    }
  }

  async function persistBuffer(
    path: string,
    text: string,
    saveOptions: { explicit: boolean; expectedBaseVersion: DocumentSession['baseVersion']; force?: boolean }
  ): Promise<SaveNoteResult> {
    if (ioPort.saveNoteBuffer) {
      return await ioPort.saveNoteBuffer(path, text, saveOptions)
    }

    await ioPort.saveFile!(path, text, { explicit: saveOptions.explicit })
    return {
      ok: true,
      version: saveOptions.expectedBaseVersion ?? { mtimeMs: Date.now(), size: text.length }
    }
  }

  async function flushUiFrame() {
    await nextTick()
    await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()))
  }

  async function flushPaintBarrier() {
    await nextTick()
    await new Promise<void>((resolve) => {
      const raf = window.requestAnimationFrame ?? ((callback: FrameRequestCallback) => window.setTimeout(() => callback(performance.now()), 16))
      raf(() => resolve())
    })
  }

  /**
   * Empty notes still need a real paragraph so the editor has a stable focus target.
   *
   * This keeps saved markdown empty while ensuring newly opened notes do not render
   * as a blank doc with nothing to focus.
   */
  function toLoadedTiptapDoc(blocks: EditorBlock[]) {
    const doc = toTiptapDoc(blocks)
    if (Array.isArray(doc.content) && doc.content.length > 0) return doc
    return {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: []
        }
      ]
    }
  }

  function showLoadingOverlay(body: string, stageLabel: string, progressPercent: number, indeterminate = false) {
    if (!uiPort.ui.isLoadingLargeDocument.value) {
      uiPort.ui.isLoadingLargeDocument.value = true
      uiPort.ui.loadDocumentStats.value = { chars: body.length, lines: documentPort.countLines(body) }
    }
    uiPort.ui.loadStageLabel.value = stageLabel
    uiPort.ui.loadProgressPercent.value = progressPercent
    uiPort.ui.loadProgressIndeterminate.value = indeterminate
  }

  /**
   * Loads a file into the active session editor.
   *
   * Invariants:
   * - Drops stale completions using `requestId` guard checks before and after async steps.
   * - Never applies loaded content when `currentPath` changed mid-flight.
   *
   * Failure behavior:
   * - Catches read/parse errors and stores a user-safe message via `setSaveError`.
   */
  async function loadCurrentFile(path: string, loadOptions?: { forceReload?: boolean; requestId?: number }) {
    if (!path) return
    if (options.isSourceMode?.(path)) return
    await documentPort.ensurePropertySchemaLoaded()
    if (typeof loadOptions?.requestId === 'number' && !requestPort.isCurrentRequest(loadOptions.requestId)) {
      return
    }

    const session = sessionPort.ensureSession(path)
    const editor = sessionPort.getEditor()
    if (!editor) {
      return
    }
    const shouldReloadContent = !session.isLoaded || Boolean(loadOptions?.forceReload)

    // A tab that just moved from another pane hands off its reading state here.
    // The entry is always taken so a stash that no longer matches a fresh load
    // (the receiving pane already held the document) is dropped, not replayed
    // on a later, unrelated load.
    const handoff = takeDocumentViewHandoff(path)
    if (handoff && shouldReloadContent && !session.isLoaded) {
      session.scrollTop = Math.max(0, Math.round(handoff.scrollTop))
      session.scrollAnchor = handoff.scrollAnchor ?? null
      session.caret = handoff.caret
    }

    if (shouldReloadContent) {
      sessionPort.setSaveError(path, '')
      uiPort.clearAutosaveTimer()
      uiPort.clearOutlineTimer(path)
      uiPort.resetTransientUiState()
      uiPort.ui.isLoadingLargeDocument.value = false
      uiPort.ui.loadStageLabel.value = ''
      uiPort.ui.loadProgressPercent.value = 0
      uiPort.ui.loadProgressIndeterminate.value = false
      uiPort.ui.loadDocumentStats.value = null
    }

    let largeDocOverlayShownAt = 0
    let overlayDelayTimer: number | null = null
    const loadStartedAt = Date.now()
    // The overlay only appears once the load has already taken this long, so
    // sub-2s loads never flash it. Checked at each async stage boundary because
    // the main thread is blocked during parse/render.
    const overlayDelayElapsed = () => Date.now() - loadStartedAt >= largeDocOverlayDelayMs
    try {
      if (shouldReloadContent) {
        const snapshot = await readSnapshot(path)
        if (typeof loadOptions?.requestId === 'number' && !requestPort.isCurrentRequest(loadOptions.requestId)) {
          return
        }
        // A document already in memory for this exact disk version (for example
        // after a pane move) skips markdown parsing and doc construction below.
        const cachedDoc = getCachedDocument(path, snapshot.version)

        documentPort.parseAndStoreFrontmatter(path, snapshot.content)
        const rawBody = documentPort.frontmatterByPath.value[path]?.body ?? snapshot.content
        // A first `# <file name>` heading is the note title, not body content:
        // track it and strip it before markdown conversion.
        const titleHeadingMatch = matchTitleHeading(rawBody, documentPort.noteTitleFromPath(path))
        if (titleHeadingMatch) {
          documentPort.setHiddenHeading(path, titleHeadingMatch.text)
        } else {
          documentPort.clearHiddenHeading(path)
        }
        const body = titleHeadingMatch ? stripTitleHeading(rawBody) : rawBody
        const isLargeDocument = snapshot.content.length >= uiPort.largeDocThreshold
        // One pass over the source feeds both the overlay decision and the
        // heavy-render wait below, instead of scanning the body twice.
        const heavyAnalysis = analyzeHeavyRenderMarkdown(body)
        const shouldShowOverlayEarly = isLargeDocument || heavyAnalysis.complexityScore >= heavyRenderComplexityThreshold

        // Arm the delayed overlay: if the load is still running when the delay
        // expires (e.g. during a long heavy-render wait), show it then. Loads
        // that finish before the delay never flash the overlay at all.
        if (shouldShowOverlayEarly && largeDocOverlayDelayMs > 0) {
          overlayDelayTimer = window.setTimeout(() => {
            overlayDelayTimer = null
            if (typeof loadOptions?.requestId === 'number' && !requestPort.isCurrentRequest(loadOptions.requestId)) return
            if (sessionPort.currentPath.value !== path) return
            if (!uiPort.ui.isLoadingLargeDocument.value) {
              largeDocOverlayShownAt = Date.now()
              showLoadingOverlay(body, 'Loading document...', 50, true)
            }
          }, largeDocOverlayDelayMs)
        }

        if (shouldShowOverlayEarly && overlayDelayElapsed()) {
          largeDocOverlayShownAt = Date.now()
          showLoadingOverlay(body, 'Parsing markdown blocks...', 35, false)
          await flushUiFrame()
        }

        const parsed = cachedDoc ? null : markdownToEditorData(body)
        documentPort.syncLoadedTitle(path, documentPort.noteTitleFromPath(path))
        const shouldWaitForHeavyRender = heavyAnalysis.isHeavy && typeof options.waitForHeavyRenderIdle === 'function'
        const heavyRenderEpoch = shouldWaitForHeavyRender && typeof options.captureHeavyRenderEpoch === 'function'
          ? options.captureHeavyRenderEpoch()
          : 0

        // A slow parse can push the load past the overlay delay; show it here,
        // before setContent blocks the main thread again.
        if (shouldShowOverlayEarly && !uiPort.ui.isLoadingLargeDocument.value && overlayDelayElapsed()) {
          largeDocOverlayShownAt = Date.now()
          showLoadingOverlay(body, 'Rendering blocks in editor...', 70, false)
        }
        if (uiPort.ui.isLoadingLargeDocument.value) {
          uiPort.ui.loadStageLabel.value = 'Rendering blocks in editor...'
          uiPort.ui.loadProgressPercent.value = 70
          await flushUiFrame()
        }

        sessionPort.setSuppressOnChange(true)
        try {
          if (cachedDoc) {
            // Reuse the immutable cached doc instead of rebuilding it from
            // markdown: same schema and plugins, fresh state on the new editor.
            session.editor.view.updateState(EditorState.create({
              schema: session.editor.schema,
              doc: cachedDoc,
              plugins: session.editor.state.plugins
            }))
          } else {
            session.editor.commands.setContent(toLoadedTiptapDoc(parsed!.blocks as EditorBlock[]), { emitUpdate: false })
          }
          if (!session.isLoaded) {
            // setContent can synchronously capture a temporary end-of-document caret.
            const handoffCaret = handoff?.caret
            if (handoffCaret) {
              applyHandoffCaret(session.editor, handoffCaret)
            } else {
              // Replacing the empty document maps its caret to the end, selecting a
              // trailing atom (for example a callout). Start at the first text cursor.
              session.editor.commands.command(({ tr }) => {
                const selection = Selection.findFrom(tr.doc.resolve(0), 1, true)
                if (selection) tr.setSelection(selection)
                return true
              })
            }
          }
        } finally {
          sessionPort.setSuppressOnChange(false)
        }

        if (
          shouldWaitForHeavyRender &&
          !uiPort.ui.isLoadingLargeDocument.value &&
          typeof options.hasPendingHeavyRender === 'function' &&
          options.hasPendingHeavyRender({ sinceSeq: heavyRenderEpoch })
        ) {
          // Why/invariant: below-threshold docs can still trigger expensive async node renders.
          // Delay escalation prevents unnecessary blocking for near-instant renders.
          await new Promise<void>((resolve) => window.setTimeout(resolve, heavyOverlayDelayMs))
          if (typeof loadOptions?.requestId === 'number' && !requestPort.isCurrentRequest(loadOptions.requestId)) {
            return
          }
          if (options.hasPendingHeavyRender({ sinceSeq: heavyRenderEpoch }) && overlayDelayElapsed()) {
            largeDocOverlayShownAt = Date.now()
            showLoadingOverlay(body, 'Finalizing rich blocks...', 90, true)
            await flushUiFrame()
          }
        }

        if (shouldWaitForHeavyRender) {
          // Why/invariant: Mermaid/table node views may resolve asynchronously after setContent.
          // Waiting for heavy render idle avoids first-load reveal flicker on complex documents.
          if (uiPort.ui.isLoadingLargeDocument.value) {
            uiPort.ui.loadStageLabel.value = 'Finalizing rich blocks...'
            uiPort.ui.loadProgressPercent.value = 90
            uiPort.ui.loadProgressIndeterminate.value = true
          }
          await options.waitForHeavyRenderIdle?.({
            timeoutMs: heavyRenderIdleTimeoutMs,
            settleMs: heavyRenderIdleSettleMs,
            sinceSeq: heavyRenderEpoch
          }) ?? true
          if (typeof loadOptions?.requestId === 'number' && !requestPort.isCurrentRequest(loadOptions.requestId)) {
            return
          }
          await flushPaintBarrier()
          if (uiPort.ui.isLoadingLargeDocument.value) {
            uiPort.ui.loadProgressIndeterminate.value = false
          }
        }

        session.loadedText = snapshot.content
        session.baseVersion = snapshot.version
        session.currentDiskVersion = snapshot.version
        session.conflict = null
        session.isLoaded = true
        cacheDocument(path, snapshot.version, session.editor.state?.doc)
        sessionPort.setDirty(path, false)
      }

      if (shouldReloadContent) {
        // Why/invariant: a fresh Tiptap mount can display the preloaded empty
        // document for one frame before the new content is painted. Treating
        // load completion as "ready" only after a paint barrier avoids early
        // focus requests being overwritten by the later content commit.
        await flushPaintBarrier()
      } else {
        await nextTick()
      }
      if (typeof loadOptions?.requestId === 'number' && !requestPort.isCurrentRequest(loadOptions.requestId)) {
        return
      }
      if (sessionPort.currentPath.value !== path) {
        return
      }

      const remembered = session.scrollTop
      if (sessionPort.holder.value && typeof remembered === 'number') {
        // Anchor-first restore: keeps the exact visual position even when lazy
        // content shifted heights; falls back to the raw remembered offset.
        restoreScrollWithAnchor(session.editor, sessionPort.holder.value, session.scrollAnchor ?? null, remembered)
      }
      uiPort.emitOutlineSoon(path)
      uiPort.syncWikilinkUiFromPluginState()
      uiPort.updateGutterHitboxStyle()
    } catch (error) {
      sessionPort.setSaveError(path, error instanceof Error ? error.message : 'Could not read file.')
    } finally {
      if (overlayDelayTimer !== null) {
        window.clearTimeout(overlayDelayTimer)
        overlayDelayTimer = null
      }
      if (typeof loadOptions?.requestId === 'number' && !requestPort.isCurrentRequest(loadOptions.requestId)) return
      if (shouldReloadContent && largeDocOverlayShownAt > 0) {
        const elapsed = Date.now() - largeDocOverlayShownAt
        const remaining = minLargeDocOverlayVisibleMs - elapsed
        if (remaining > 0) {
          await new Promise<void>((resolve) => window.setTimeout(resolve, remaining))
        }
      }
      if (shouldReloadContent) {
        uiPort.ui.isLoadingLargeDocument.value = false
        uiPort.ui.loadStageLabel.value = ''
        uiPort.ui.loadProgressPercent.value = 0
        uiPort.ui.loadProgressIndeterminate.value = false
        uiPort.ui.loadDocumentStats.value = null
      }
    }
  }

  /**
   * Saves active editor content and reconciles title-driven rename before persistence.
   *
   * Why/invariant:
   * - Save validates on-disk text equality before rename/write to avoid overwriting concurrent
   *   external edits.
   * - Rename state transfer (`renameSessionPath`/`move*PathState`) occurs before writing so
   *   subsequent state updates are attributed to the final path.
   *
   * Failure behavior:
   * - Any step failure records an error with `setSaveError` and still clears `saving` in `finally`.
   */
  async function saveCurrentFile(manual = true, saveOptions?: { force?: boolean }) {
    const editor = sessionPort.getEditor()
    const initialPath = sessionPort.currentPath.value
    const initialSession = sessionPort.getSession(initialPath)
    if (!initialPath || !editor || !initialSession || initialSession.saving) return
    if (options.isSourceMode?.(initialPath)) return

    let savePath = initialPath
    if (manual) {
      pendingManualSavePaths.add(initialPath)
    }
    logEditorSync('save:start', {
      manual,
      initialPath,
      pendingManualSavePaths: Array.from(pendingManualSavePaths)
    })
    sessionPort.setSaving(savePath, true)
    if (manual) sessionPort.setSaveError(savePath, '')

    try {
      const rawBlocks = documentPort.serializeCurrentDocBlocks()
      const requestedTitle = documentPort.commitTitle(initialPath) || documentPort.getCurrentTitle(initialPath) || documentPort.noteTitleFromPath(initialPath)
      const lastLoaded = initialSession.loadedText

      const renameResult = await ioPort.renameFileFromTitle(initialPath, requestedTitle)
      savePath = renameResult.path
      logEditorSync('save:rename_result', {
        manual,
        initialPath,
        requestedTitle,
        savePath
      })
      let bodyMarkdown = serializeBlocksMarkdown(rawBlocks)
      // While the title heading is hidden, it is derived state: regenerate it
      // from the post-rename file name stem so file name and first line stay
      // in sync (and self-heal after a sanitizing title edit).
      if (documentPort.getHiddenHeading(initialPath) !== null) {
        bodyMarkdown = composeTitleHeading(renameResult.title, bodyMarkdown)
      }
      const frontmatterState = documentPort.frontmatterByPath.value[savePath] ?? documentPort.frontmatterByPath.value[initialPath]
      const frontmatterYaml = documentPort.propertyEditorMode.value === 'raw'
        ? (documentPort.rawYamlByPath.value[savePath] ?? documentPort.rawYamlByPath.value[initialPath] ?? '')
        : serializeFrontmatter(documentPort.serializableFrontmatterFields(frontmatterState?.fields ?? []))
      const markdown = composeMarkdownDocument(bodyMarkdown, frontmatterYaml)

      if (!manual && savePath === initialPath && markdown === lastLoaded) {
        sessionPort.setDirty(savePath, false)
        return
      }

      if (savePath !== initialPath) {
        sessionPort.renameSessionPath(initialPath, savePath)
        sessionPort.moveLifecyclePathState(initialPath, savePath)
        documentPort.moveFrontmatterPathState(initialPath, savePath)
        documentPort.moveTitlePathState(initialPath, savePath)
        documentPort.syncLoadedTitle(savePath, renameResult.title)
        if (manual) {
          pendingManualSavePaths.add(savePath)
        }
        logEditorSync('save:rename_applied', {
          manual,
          from: initialPath,
          to: savePath,
          pendingManualSavePaths: Array.from(pendingManualSavePaths)
        })
        uiPort.emitPathRenamed({ from: initialPath, to: savePath, manual })
      }

      // A title-driven rename on an existing note is still the same logical file version.
      // Keep the original base version so the conditional save does not self-conflict
      // after the rename has already materialized on disk.
      const expectedBaseVersion = initialSession.baseVersion
      const result = await persistBuffer(savePath, markdown, {
        explicit: manual,
        expectedBaseVersion,
        force: Boolean(saveOptions?.force)
      })

      if (!result.ok) {
        if (result.reason === 'CONFLICT') {
          logEditorSync('save:conflict', {
            manual,
            savePath,
            diskVersion: result.diskVersion
          })
          const conflictedSession = sessionPort.getSession(savePath)
          if (conflictedSession) {
            conflictedSession.currentDiskVersion = result.diskVersion
            conflictedSession.conflict = {
              kind: 'modified',
              diskVersion: result.diskVersion,
              diskContent: result.diskContent,
              detectedAt: Date.now()
            }
          }
          sessionPort.setDirty(savePath, true)
          sessionPort.setSaveError(savePath, 'File changed on disk. Resolve the conflict before saving.')
          return
        }

        logEditorSync('save:error', {
          manual,
          savePath,
          reason: result.reason,
          message: result.message
        })
        sessionPort.setSaveError(savePath, result.message)
        sessionPort.setDirty(savePath, true)
        return
      }

      logEditorSync('save:success', {
        manual,
        savePath,
        version: result.version
      })
      const savedSession = sessionPort.getSession(savePath)
      if (savedSession) {
        savedSession.loadedText = markdown
        savedSession.baseVersion = result.version
        savedSession.currentDiskVersion = result.version
        savedSession.conflict = null
        savedSession.isLoaded = true
        // Keep the in-memory doc in sync with the new disk version so a later
        // pane move reuses it instead of reloading from disk.
        cacheDocument(savePath, result.version, savedSession.editor.state?.doc)
      }

      documentPort.parseAndStoreFrontmatter(savePath, markdown)
      documentPort.syncLoadedTitle(savePath, renameResult.title)
      sessionPort.setDirty(savePath, false)
    } catch (error) {
      logEditorSync('save:exception', {
        manual,
        savePath,
        message: error instanceof Error ? error.message : 'Could not save file.'
      })
      sessionPort.setSaveError(savePath, error instanceof Error ? error.message : 'Could not save file.')
    } finally {
      if (manual) {
        pendingManualSavePaths.delete(initialPath)
        pendingManualSavePaths.delete(savePath)
      }
      logEditorSync('save:finally', {
        manual,
        initialPath,
        savePath,
        pendingManualSavePaths: Array.from(pendingManualSavePaths)
      })
      sessionPort.setSaving(savePath, false)
      uiPort.emitOutlineSoon(savePath)
    }
  }

  /**
   * Saves one open document session by path without activating it and without
   * title-driven rename, so workspace mutations can flush unsaved buffers before
   * rewriting links on disk. Returns false when the conditional save conflicts
   * or fails; a clean session is a no-op success.
   */
  async function saveOpenFile(path: string): Promise<boolean> {
    if (!path || options.isSourceMode?.(path)) return false
    const session = sessionPort.getSession(path)
    if (!session) return false
    if (!session.dirty || session.saving) return !session.dirty

    sessionPort.setSaving(path, true)
    sessionPort.setSaveError(path, '')
    try {
      const blocks = documentPort.serializeDocBlocksForPath(path)
      const bodyMarkdown = serializeBlocksMarkdown(blocks)
      const frontmatterState = documentPort.frontmatterByPath.value[path]
      const frontmatterYaml = documentPort.propertyEditorMode.value === 'raw'
        ? (documentPort.rawYamlByPath.value[path] ?? '')
        : serializeFrontmatter(documentPort.serializableFrontmatterFields(frontmatterState?.fields ?? []))
      const markdown = composeMarkdownDocument(bodyMarkdown, frontmatterYaml)

      const result = await persistBuffer(path, markdown, {
        explicit: false,
        expectedBaseVersion: session.baseVersion
      })
      if (!result.ok) {
        sessionPort.setSaveError(path, result.reason === 'CONFLICT' ? 'File changed on disk. Resolve the conflict before saving.' : result.message)
        sessionPort.setDirty(path, true)
        return false
      }
      session.loadedText = markdown
      session.baseVersion = result.version
      session.currentDiskVersion = result.version
      session.conflict = null
      cacheDocument(path, result.version, session.editor.state?.doc)
      documentPort.parseAndStoreFrontmatter(path, markdown)
      sessionPort.setDirty(path, false)
      return true
    } catch (error) {
      sessionPort.setSaveError(path, error instanceof Error ? error.message : 'Could not save file.')
      sessionPort.setDirty(path, true)
      return false
    } finally {
      sessionPort.setSaving(path, false)
    }
  }

  return {
    loadCurrentFile,
    saveCurrentFile,
    saveOpenFile,
    shouldIgnoreWatcherChangeForPath: (path: string) => pendingManualSavePaths.has(path)
  }
}
