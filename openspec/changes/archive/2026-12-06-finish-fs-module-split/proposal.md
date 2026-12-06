# Proposal

## Why

The responsibility-based split of the Rust filesystem modules was left unfinished: `fs_ops.rs` (1085 lines) still holds about 795 lines of tests that belong to the modules extracted earlier, and `fs_preview.rs` (1169 lines) mixes three unrelated preview pipelines. Tests far from the code they cover, and mixed responsibilities, make review and future changes harder.

## What Changes

- Relocate the test module of `fs_ops.rs` to the modules the tests actually cover: mutation tests (create/rename/move/copy/duplicate/trash) to `fs_mutation.rs`, listing tests (tree, markdown files, ignore rules) to `fs_list.rs`, inline-note and extracted-note tests to `note_extraction.rs`, and preview tests to the new preview modules; `fs_ops.rs` keeps only tests of its own commands (external open, URL sanitization, reveal in file manager).
- Split `fs_preview.rs` into three focused modules along the existing pipeline boundaries: image preview (mime type, data URL, text/binary detection helpers), spreadsheet preview (calamine rendering, sheet HTML, tabs script), and Pandoc preview (docx page-break sentinels, HTML decoration, page metrics, binary resolution).
- Keep all Tauri command signatures, `pub use` re-exports from `fs_ops`, and observable behavior unchanged.
- Tests move with their code: each new module owns its `#[cfg(test)]` tests, no test logic is dropped or rewritten beyond import/visibility adjustments.

## Capabilities

### New Capabilities

None. This change is an internal refactoring and test relocation, declared with `skip_specs: true`.

### Modified Capabilities

None. Existing product behavior and its main specifications are unchanged.

## Impact

- Backend only (`src-tauri/src`): `fs_ops.rs`, `fs_preview.rs`, `fs_mutation.rs`, `fs_list.rs`, `note_extraction.rs`, `fs_read.rs` (import paths), and `lib.rs` (module declarations).
- No Tauri command, frontend service, or IPC contract changes.
- No dependency upgrades and no `CHANGELOG.md` changes.
