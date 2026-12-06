# Proposal

## Why

The codebase has grown to 226 TypeScript files, 97 Vue components, and 22 Rust modules (~67k lines frontend, ~10k lines backend). While test coverage is good (259 test files), several structural issues threaten long-term maintainability: oversized files (App.vue at 2694 lines, fs_ops.rs at 3088 lines), duplicated utility functions across composables, excessive `unwrap()`/`expect()` calls in Rust error paths (80+130 in two files alone), silent error swallowing in frontend `.catch()` handlers, and missing tests on the largest frontend components. Addressing these now prevents accumulated complexity from slowing future feature work.

## What Changes

- **Deduplicate shared utilities**: Extract `logEditorSync()` (duplicated in `useEditorFilesystemSync.ts` and `useEditorFileLifecycle.ts`) and the `requestAnimationFrame` fallback pattern (duplicated in 4 tiptap node views) into shared lib modules.
- **Split oversized files**: Break `fs_ops.rs` (3088 lines) into focused modules (`fs_list`, `fs_read`, `fs_mutation`, `note_extraction`). Extract reactive logic from `App.vue` (2694 lines) into dedicated composables.
- **Harden Rust error handling**: Replace `unwrap()`/`expect()` with propagated `Result` in user-facing filesystem paths, starting with `workspace_mutation_preflight.rs` (80 unwraps) and `fs_ops.rs` (130 expects).
- **Add missing tests**: Cover `useFrontmatterProperties.ts` (676 lines, no test), `App.vue`, `EditorView.vue`, `markdown_index.rs` (638 lines, no Rust tests), and `index_schema.rs` (364 lines, no Rust tests).
- **Gate debug logging**: Wrap `console.info` calls in `useAppIndexingController.ts` and editor sync composables behind a dev-mode or user setting flag.
- **Document exported APIs**: Add missing TSDoc on `htmlSanitizer.ts` exports and audit `shared/lib/` for compliance with AGENTS.md documentation rules.
- **Improve error visibility**: Replace silent `.catch(() => undefined)` patterns with logged errors where the failure is meaningful.

## Capabilities

### New Capabilities
- `code-quality`: Internal quality requirements for the codebase — file size limits, deduplication of shared utilities, Rust error handling standards, test coverage on large modules, debug logging gating, and TSDoc compliance for exported APIs.

### Modified Capabilities
- (none — no existing spec-level behavior changes)

## Impact

- **Frontend**: `src/app/App.vue`, `src/domains/editor/composables/useEditorFilesystemSync.ts`, `src/domains/editor/composables/useEditorFileLifecycle.ts`, `src/domains/editor/components/editor/tiptap/*.vue`, `src/domains/editor/composables/useFrontmatterProperties.ts`, `src/app/composables/useAppIndexingController.ts`, `src/shared/lib/htmlSanitizer.ts`, plus new shared utility modules and new test files.
- **Backend**: `src-tauri/src/fs_ops.rs` (split into modules), `src-tauri/src/workspace_mutation_preflight.rs`, `src-tauri/src/markdown_index.rs`, `src-tauri/src/index_schema.rs`, plus new Rust test modules.
- **No API changes**: All changes are internal refactorings; no Tauri command signatures or frontend service contracts change.
- **No dependency changes**: No package upgrades (per AGENTS.md policy).
