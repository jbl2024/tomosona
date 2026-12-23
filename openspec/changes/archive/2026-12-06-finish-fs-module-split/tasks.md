# Tasks

## 1. Baseline and shared test helpers

- [x] 1.1 Record the baseline: run `cargo test` in `src-tauri` and note the total number of tests and passing status (acceptance gate: same count and outcomes after the refactor)
- [x] 1.2 Add `#[cfg(test)] pub(crate)` helpers `fs_test_dir()` and `activate_test_workspace()` in `lib.rs` next to `workspace_test_guard()`, replacing `make_temp_dir`/`activate_workspace` usage; verify `cargo check --no-default-features` passes

## 2. Split fs_preview into a directory module

- [x] 2.1 Convert `src/fs_preview.rs` to `src/fs_preview/` with `mod.rs` holding the module header, `mod image; mod spreadsheet; mod pandoc;`, the re-exports, and the shared helpers (`binary_file_extension_for_path`, `looks_like_text`, `preview_srcdoc_csp_meta`); verify `cargo check --no-default-features` passes with all `crate::fs_preview::*` import paths unchanged
- [x] 2.2 Move the image pipeline (`image_mime_type_for_path`, `read_image_data_url`) into `fs_preview/image.rs` and verify `cargo check --no-default-features` passes
- [x] 2.3 Move the spreadsheet pipeline (calamine rendering, `escape_html`, column/cell helpers, sheet HTML, tab script, `render_spreadsheet_preview_html` command) into `fs_preview/spreadsheet.rs`; make pipeline-local helpers private; verify `cargo check --no-default-features` passes
- [x] 2.4 Move the Pandoc pipeline (format detection, HTML scanning helpers, `PAGE_BREAK_SENTINEL`, page-break sentinels, `parse_pg_sz_px`, `docx_page_size_px`, decoration, `TempDocxGuard`, binary resolution, `render_pandoc_preview_html` command) into `fs_preview/pandoc.rs`; make pipeline-local helpers private; verify `cargo check --no-default-features` passes
- [x] 2.5 Move the preview tests out of `fs_ops.rs` into their pipeline files: spreadsheet tests into `fs_preview/spreadsheet.rs`, pandoc/CSP/decoration/sentinel/mermaid-fixture tests into `fs_preview/pandoc.rs`, adapting only the `use super::` import lists; verify `cargo test fs_preview` passes

## 3. Relocate remaining fs_ops tests to their owning modules

- [x] 3.1 Move the mutation tests (create/rename/move/copy/duplicate/trash, incl. the `recent_internal_write_for` assertion) into a `#[cfg(test)] mod tests` in `fs_mutation.rs`; verify `cargo test fs_mutation` passes
- [x] 3.2 Move the listing tests (`list_tree_*`, `list_markdown_files_*`, `children_mark_protected_markdown_pages`) into `fs_list.rs`; verify `cargo test fs_list` passes
- [x] 3.3 Move the note extraction tests (`inline_note_*`, `create_extracted_note_*`) into `note_extraction.rs`; verify `cargo test note_extraction` passes
- [x] 3.4 Move the read tests (`is_text_file_*`, `read_pdf_data_url_*`) into `fs_read.rs`; verify `cargo test fs_read` passes

## 4. Cleanup and integration checks

- [x] 4.1 Reduce `fs_ops.rs`'s test module to its own command tests (external open, URL sanitization, reveal in file manager) and prune the now-dead import lists; verify `cargo test fs_ops` passes
- [x] 4.2 Run the full `cargo test` in `src-tauri` and compare against the 1.1 baseline: identical test count and all passing; run `cargo check --no-default-features` warning-free
- [x] 4.3 Update module header comments where boundaries changed (fs_preview mod.rs and the three pipeline files) so they describe ownership accurately; verify headers match file contents

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
