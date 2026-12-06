# Tasks

## Approved Closure Scope

The user approved closure on the delivered refactoring scope. The six unfinished original tasks are recorded under Workflow follow-up without completion checkboxes. They were removed from this change's delivery scope, not implemented or marked done. No product specification is added (`skip_specs: true`); AGENTS.md remains applicable.

## 1. Deduplicate shared utilities

- [x] 1.1 Extract `logEditorSync()` from `useEditorFilesystemSync.ts` and `useEditorFileLifecycle.ts` into `src/domains/editor/lib/editorSyncLogger.ts`, update both imports, and verify `npx vitest run src/domains/editor/composables/useEditorFilesystemSync.test.ts src/domains/editor/composables/useEditorFileLifecycle.test.ts` passes.
- [x] 1.2 Extract the `requestAnimationFrame` fallback pattern from `QuoteNodeView.vue`, `CalloutNodeView.vue`, `MermaidNodeView.vue`, and `HtmlNodeView.vue` into `src/shared/lib/raf.ts`, update all four imports, and verify `npx vitest run src/domains/editor` passes.

## 2. Split oversized Rust module fs_ops.rs

- [x] 2.1 Create `src-tauri/src/fs_list.rs` (300 lines) with directory listing functions and ignore-rule helpers from `fs_ops.rs`, re-export from `fs_ops.rs`; verified `cargo check` + `cargo test --lib --no-run` + `cargo test --lib` (151 tests OK).
- [x] 2.2 Create `src-tauri/src/fs_read.rs` (98 lines) with file reading functions from `fs_ops.rs`, re-export from `fs_ops.rs`; verified `cargo check` + `cargo test --lib --no-run` + `cargo test --lib` (151 tests OK).
- [x] 2.3 Create `src-tauri/src/fs_mutation.rs` (361 lines) with create/rename/move/copy/duplicate/trash from `fs_ops.rs`, re-export from `fs_ops.rs`; verified `cargo check` + `cargo test --lib --no-run` + `cargo test --lib` (151 tests OK).
- [x] 2.4 Create `src-tauri/src/note_extraction.rs` (182 lines) with note extraction functions from `fs_ops.rs`, re-export from `fs_ops.rs`; verified `cargo check` + `cargo test --lib --no-run` + `cargo test --lib` (151 tests OK). fs_ops.rs: 3088→1090 lines.
- [x] 2.5 Extracted the preview block (~1150 lines: images, spreadsheets, pandoc) from `fs_ops.rs` (3088→1937 lines) into `src-tauri/src/fs_preview.rs` (1169 lines); fixed test compilation by making preview helpers `pub(crate)` and updating test imports; verify `cargo test --lib` passes (141 tests OK).


## 3. Audit Rust error handling

- [x] 3.1 Audit `workspace_mutation_preflight.rs` user-facing error paths against Result-based IPC handling. Verified the reported unwrap() calls belong to test modules and production paths already propagate Results; no replacement was needed. Rust check/test compilation succeeded during implementation with the warnings deferred below.
- [x] 3.2 Audit the user-facing filesystem read paths for panic-prone error handling. Verified the reported expect() calls belong to test modules and production paths already propagate Results; no replacement was needed. Rust check/test compilation succeeded during implementation with the warnings deferred below.

## 4. Add missing test coverage

- [x] 4.1 Create `src/domains/editor/composables/useFrontmatterProperties.test.ts` covering parsing, serialization (onPropertyValueInput → rawYaml round-trip), error cases; verify `npx vitest run ...` passes (8 tests OK).
- [x] 4.2 Add `#[cfg(test)]` module to `src-tauri/src/markdown_index.rs` covering REAL index build+query (reindex_markdown_file_lexical_sync → fts_search_sync on temp workspace), invalid input (nonexistent path returns Err), plus chunk_markdown/parse_note_targets/parse_yaml_frontmatter_properties; verify `cargo test markdown_index` passes (9 tests OK).
- [x] 4.3 Add `#[cfg(test)]` module to `src-tauri/src/index_schema.rs` covering ensure_index_schema on in-memory SQLite, idempotency, LEGACY MIGRATION (v3 lexical DB → current version, content preserved, insertion and FTS search verified), and min_max_normalize; verify `cargo test index_schema` passes (7 tests OK).
- [x] 4.4 Create `src/app/App.test.ts` covering persisted workspace boot and listener disposal, switching/closing workspaces through shell events, picker cancellation, failed workspace opening, and shortcuts modal open/edit/close/reopen. Heavy views remain stubbed while App wiring and composables run. Every mounted app is unmounted after its test; background dictionary warmup is mocked. Verified `npx vitest run src/app/App.test.ts` (5 tests at the initial checkpoint), `make test-front` (262 files / 1705 tests passed, 1 todo at that checkpoint), and `npx vue-tsc --noEmit`.

## 5. Gate debug logging

- [x] 5.1 Create `src/shared/lib/debugLog.ts` with a dev-gated `info()` wrapper (`import.meta.env.DEV` check), plus tests verifying dev-mode logging AND production silence (vi.stubEnv DEV=false); verify `npx vitest run src/shared/lib/debugLog.test.ts` passes (4 tests OK).
- [x] 5.2 Replace `console.info('[index] ...')` calls in `useAppIndexingController.ts` with `debugLog.info(...)`; verify `npx vitest run src/app/composables/useAppIndexingController.test.ts` passes.
- [x] 5.3 Replace `console.info('[editor-sync] ...')` calls in `useEditorFilesystemSync.ts` and `useEditorFileLifecycle.ts` with the shared `debugLog` (or the extracted `editorSyncLogger`); verify editor composable tests pass.

## 6. Document exported APIs and improve error visibility

- [x] 6.1 Add TSDoc to all exports in `src/shared/lib/htmlSanitizer.ts` describing intent, side effects, and failure behavior; verify `npx vue-tsc --noEmit` passes (TSDoc is comment-only, no behavior change).
- [x] 6.3 Add explanatory comments to intentional `.catch(() => undefined)` sites (`IntegratedTerminalPanel.vue`) and add `console.warn` with context at the actual rejection-absorbing handler in unexpected-failure sites (`useAppQuickOpen.ts:521`, `workspaceMutationScheduler.ts` queue absorber, `useWorkspaceMutationEffects.ts` queue absorber, `EditorView.vue:726`); scheduler warning covered by a dedicated test (failing task → warn emitted → next task runs); verify affected tests pass.

## 7. Decompose App.vue shell component


- [x] 7.4 Consolidate note/folder/date form state, modal open/close/focus, keyboard handlers, template choices, validation and submission in `useAppShellWorkspaceEntries`; remove duplicate state and circular modal adapters from `App.vue`. Verified 25 targeted tests (including App creation/opening and cancellation), full frontend suite (1713 passed, 1 todo), and TypeScript. `App.vue`: 2695 to 2653 lines at that checkpoint; the broader original 7.1-7.3 goals are deferred below.

- [x] 7.5 Extract palette result dispatch, note-result secondary actions and breadcrumb routing into `useAppShellResultActions`; extract active protection state, status refresh and listener lifecycle into `useActivePageProtection`. Preserve targets, close policy, link aliases and stale-path handling. Verified 57 targeted tests, full frontend suite (264 files / 1742 passed, 1 todo), and TypeScript. `App.vue`: 2653 to 2557 lines.

- [x] 7.6 Delete `useAppShellModalState` and own terminal state in `useAppShellTerminal`, utility modal/settings state in `useAppShellModals`, palette lifecycle state in `useAppShellQuickOpen`, and theme preview state in `useAppThemePicker`. Keep result derivation and command execution in existing controllers. Cover workspace gating, deferred focus, palette loading/cancellation, preview rollback/confirmation and App palette-to-settings/theme flows. Verified 85 targeted tests, 268 frontend files / 1759 passed (1 todo), and TypeScript. `App.vue`: 2557 to 2529 lines; chrome/zoom/dictionary refs remain local for later migration.

- [x] 7.7 Own overflow state and close/toggle actions in `useAppShellChromeRuntime`, and own the shared zoom ref in `useAppShellPersistence`; remove their local refs from `App.vue`. Preserve history dismissal, zoom refresh on menu open, finite-value clamping and stored fallback. Verified 30 targeted tests, full frontend suite (268 files / 1776 passed, 1 todo), and TypeScript. App integration covers persisted zoom, menu reopen refresh and zoom in/out/reset. `App.vue`: 2529 to 2526 lines; dictionary state remains local.

- [x] 7.8 Move dictionary modal visibility, workspace gating and open/close/focus lifecycle into `useAppShellModals`. Remove its local ref from `App.vue` and the obsolete dictionary methods/workspace dependency from `useAppShellRootWorkflow`. Verify no-workspace rejection, independent state, deferred focus restoration, live workspace checks and App palette open/close/reopen with the correct workspace. Verified 19 targeted tests, full frontend suite (268 files / 1779 passed, 1 todo), and TypeScript. `App.vue` remains 2528 lines; the overall size/decomposition goals are deferred below.

## 8. Final verification

- [x] 8.1 Run `make test-front` (full frontend suite) and verify all tests pass. RESULT: 268 files, 1779 tests passed, 1 todo.
- [x] 8.3 Run `npx vue-tsc --noEmit` and verify no type errors. RESULT: clean.

## Workflow follow-up

### Deferred work outside the approved closure

Original task IDs and known gaps are retained below as uncompleted follow-up work. They are plain bullets so the completed delivery scope can be archived; no replacement change has been opened.

- Original 2.6 Complete the size requirement for `fs_ops.rs` (1090 lines) and `fs_preview.rs` (1169 lines), moving tests with their ownership and splitting preview responsibilities; verify `cargo check`, `cargo test --lib --no-run`, and `cargo test --lib`.

- Original 6.2 Audit remaining `src/shared/lib/*.ts` files for missing TSDoc on exports; added TSDoc to `searchSnippets.ts` (SearchSnippetPart, parseSearchSnippet). NOTE: apiTypes.ts and themeRegistry.ts type exports still lack per-export TSDoc — tracked as follow-up. Verify `npx vue-tsc --noEmit` passes.

- Original 7.1 Extract cohesive reactive workflows from `App.vue`, with state and handlers owned together. Workspace entry forms now live in `useAppShellWorkspaceEntries`, active protection state in `useActivePageProtection`; `useAppShellModalState` has been deleted: terminal, utility modals, palette lifecycle and theme picker own their state. Overflow now belongs to `useAppShellChromeRuntime`, zoom to `useAppShellPersistence`; the dictionary modal state and its workspace/focus lifecycle now belong to `useAppShellModals`; other inline computed/editor groups still require workflow ownership.

- Original 7.2 Extract inline handler functions (e.g., `onQuickOpenSelectPaletteResult`, `onBreadcrumbAction`, `refreshActiveProtection`) into the appropriate existing shell composables; verify `make test-front` passes. IN PROGRESS: workspace entry form state and modal handlers now live with submission logic in useAppShellWorkspaceEntries; palette result/Tab-menu/breadcrumb handlers now live in `useAppShellResultActions`, and active protection status and its event lifecycle in `useActivePageProtection`; terminal and settings state/handlers now have their workflow owners; the remaining editor/pane handlers still need theirs.

- Original 7.3 Verify `App.vue` is under 800 lines after extraction and `make test-front` passes fully. NOT MET: App.vue remains above 800 lines; continue extracting workflows with their state and handlers, preserving behavior and integration coverage.

- Original 8.2 Run `cargo check` in `src-tauri` and verify no errors or new warnings. Previous `cargo test --lib`: 151 tests passed. Review found 11 library warnings and 13 test-build warnings; remove unused imports and handle ignored Results before marking this complete.

### Archive and verification

- Validate the revised artifacts with openspec validate improve-codebase-quality.
- Archive improve-codebase-quality as an internal refactoring with no product spec synchronization.
- Keep source code and AGENTS.md unchanged during this closure; code suites are not rerun for documentation-only changes.
