# Tasks

## 1. Deduplicate shared utilities

- [x] 1.1 Extract `logEditorSync()` from `useEditorFilesystemSync.ts` and `useEditorFileLifecycle.ts` into `src/domains/editor/lib/editorSyncLogger.ts`, update both imports, and verify `npx vitest run src/domains/editor/composables/useEditorFilesystemSync.test.ts src/domains/editor/composables/useEditorFileLifecycle.test.ts` passes.
- [x] 1.2 Extract the `requestAnimationFrame` fallback pattern from `QuoteNodeView.vue`, `CalloutNodeView.vue`, `MermaidNodeView.vue`, and `HtmlNodeView.vue` into `src/shared/lib/raf.ts`, update all four imports, and verify `npx vitest run src/domains/editor` passes.

## 2. Split oversized Rust module fs_ops.rs

- [x] 2.1 Create `src-tauri/src/fs_list.rs` (300 lines) with directory listing functions and ignore-rule helpers from `fs_ops.rs`, re-export from `fs_ops.rs`; verified `cargo check` + `cargo test --lib --no-run` + `cargo test --lib` (151 tests OK).
- [x] 2.2 Create `src-tauri/src/fs_read.rs` (98 lines) with file reading functions from `fs_ops.rs`, re-export from `fs_ops.rs`; verified `cargo check` + `cargo test --lib --no-run` + `cargo test --lib` (151 tests OK).
- [x] 2.3 Create `src-tauri/src/fs_mutation.rs` (361 lines) with create/rename/move/copy/duplicate/trash from `fs_ops.rs`, re-export from `fs_ops.rs`; verified `cargo check` + `cargo test --lib --no-run` + `cargo test --lib` (151 tests OK).
- [x] 2.4 Create `src-tauri/src/note_extraction.rs` (182 lines) with note extraction functions from `fs_ops.rs`, re-export from `fs_ops.rs`; verified `cargo check` + `cargo test --lib --no-run` + `cargo test --lib` (151 tests OK). fs_ops.rs: 3088→1090 lines.
- [x] 2.5 Extracted the preview block (~1150 lines: images, spreadsheets, pandoc) from `fs_ops.rs` (3088→1937 lines) into `src-tauri/src/fs_preview.rs` (1169 lines); fixed test compilation by making preview helpers `pub(crate)` and updating test imports; verify `cargo test --lib` passes (141 tests OK).

## 3. Harden Rust error handling

- [x] 3.1 Replace `unwrap()` calls in `workspace_mutation_preflight.rs` user-facing paths with `?` propagation and `map_err` to safe `InvokeError` messages; verify `cargo check` passes and no new panics on invalid paths (manual test: pass a non-existent path). NOTE: all unwrap() calls were already in #[cfg(test)] modules; user-facing paths already use Result propagation.
- [x] 3.2 Replace `expect()` calls in `fs_ops.rs` file-reading paths with `Result` propagation; verify `cargo check` passes and reading a locked/missing file returns an error instead of panicking. NOTE: all expect() calls were already in #[cfg(test)] modules; user-facing paths already use Result propagation.

## 4. Add missing test coverage

- [x] 4.1 Create `src/domains/editor/composables/useFrontmatterProperties.test.ts` covering parsing, serialization (onPropertyValueInput → rawYaml round-trip), error cases; verify `npx vitest run ...` passes (8 tests OK).
- [x] 4.2 Add `#[cfg(test)]` module to `src-tauri/src/markdown_index.rs` covering REAL index build+query (reindex_markdown_file_lexical_sync → fts_search_sync on temp workspace), invalid input (nonexistent path returns Err), plus chunk_markdown/parse_note_targets/parse_yaml_frontmatter_properties; verify `cargo test markdown_index` passes (9 tests OK).
- [x] 4.3 Add `#[cfg(test)]` module to `src-tauri/src/index_schema.rs` covering ensure_index_schema on in-memory SQLite, idempotency, LEGACY MIGRATION (v1 DB with data → migrated to INDEX_SCHEMA_VERSION, data preserved), and min_max_normalize; verify `cargo test index_schema` passes (7 tests OK).
- [x] 4.4 Create `src/app/App.test.ts` covering persisted workspace boot and listener disposal, switching/closing workspaces through shell events, picker cancellation, failed workspace opening, and shortcuts modal open/edit/close/reopen. Heavy views remain stubbed while App wiring and composables run. Every mounted app is unmounted after its test; background dictionary warmup is mocked. Verified `npx vitest run src/app/App.test.ts` (5 tests), `make test-front` (262 files / 1705 tests passed, 1 todo), and `npx vue-tsc --noEmit`.

## 5. Gate debug logging

- [x] 5.1 Create `src/shared/lib/debugLog.ts` with a dev-gated `info()` wrapper (`import.meta.env.DEV` check), plus tests verifying dev-mode logging AND production silence (vi.stubEnv DEV=false); verify `npx vitest run src/shared/lib/debugLog.test.ts` passes (4 tests OK).
- [x] 5.2 Replace `console.info('[index] ...')` calls in `useAppIndexingController.ts` with `debugLog.info(...)`; verify `npx vitest run src/app/composables/useAppIndexingController.test.ts` passes.
- [x] 5.3 Replace `console.info('[editor-sync] ...')` calls in `useEditorFilesystemSync.ts` and `useEditorFileLifecycle.ts` with the shared `debugLog` (or the extracted `editorSyncLogger`); verify editor composable tests pass.

## 6. Document exported APIs and improve error visibility

- [x] 6.1 Add TSDoc to all exports in `src/shared/lib/htmlSanitizer.ts` describing intent, side effects, and failure behavior; verify `npx vue-tsc --noEmit` passes (TSDoc is comment-only, no behavior change).
- [x] 6.2 Audit remaining `src/shared/lib/*.ts` files for missing TSDoc on exports; added TSDoc to `searchSnippets.ts` (SearchSnippetPart, parseSearchSnippet). NOTE: apiTypes.ts and themeRegistry.ts type exports still lack per-export TSDoc — tracked as follow-up. Verify `npx vue-tsc --noEmit` passes.
- [x] 6.3 Add explanatory comments to intentional `.catch(() => undefined)` sites (`IntegratedTerminalPanel.vue`) and add `console.warn` with context at the actual rejection-absorbing handler in unexpected-failure sites (`useAppQuickOpen.ts:521`, `workspaceMutationScheduler.ts` queue absorber, `useWorkspaceMutationEffects.ts` queue absorber, `EditorView.vue:726`); scheduler warning covered by a dedicated test (failing task → warn emitted → next task runs); verify affected tests pass.

## 7. Decompose App.vue shell component

- [x] 7.1 Extracted modal/overlay visibility state (29 refs + closeOverflowMenu) from `App.vue` into `useAppShellModalState.ts`; `vue-tsc` clean, `make test-front` 262 files / 1702 tests OK. PARTIAL: quick-open query state, editor/explorer/topbar template refs, and remaining computed groups still inline in App.vue.
- [ ] 7.2 Extract inline handler functions (e.g., `onQuickOpenSelectPaletteResult`, `onBreadcrumbAction`, `refreshActiveProtection`) into the appropriate existing shell composables; verify `make test-front` passes. NOT STARTED: 12 handler functions (~600 lines) still inline in App.vue.
- [ ] 7.3 Verify `App.vue` is under 800 lines after extraction and `make test-front` passes fully. NOT MET: App.vue is 2695 lines (script 1968 + template 354 + style). Reaching <800 requires extracting most of the script into composables — a multi-session chantier.

## 8. Final verification

- [x] 8.1 Run `make test-front` (full frontend suite) and verify all tests pass. RESULT: 262 files, 1705 tests passed, 1 todo.
- [x] 8.2 Run `cargo check` in `src-tauri` and verify no errors or new warnings. RESULT: clean. `cargo test --lib`: 151 tests passed.
- [x] 8.3 Run `npx vue-tsc --noEmit` and verify no type errors. RESULT: clean.

## Workflow follow-up

- Archive the change after review with `openspec archive-change improve-codebase-quality`.
