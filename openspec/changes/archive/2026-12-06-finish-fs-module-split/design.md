# Design

## Context

See `proposal.md` for motivation. Current state:

- `fs_ops.rs` (1085 lines): shared path/name validation helpers, workspace and external-open commands, plus a `#[cfg(test)] mod tests` block (lines 292-1085, ~795 lines) that mostly tests code extracted in the previous refactoring into `fs_mutation.rs`, `fs_list.rs`, `note_extraction.rs`, `fs_read.rs` and `fs_preview.rs`.
- `fs_preview.rs` (1169 lines): three independent preview pipelines behind one flat module — image/data-URL reading, calamine spreadsheet rendering, and Pandoc/docx HTML rendering with page-break sentinels — plus shared file-kind detection helpers used by `fs_read.rs`.
- Existing consumers keep working through re-exports: `fs_ops.rs` does `pub use crate::fs_preview::*`, `fs_read.rs` imports `binary_file_extension_for_path` and `looks_like_text` from `fs_preview`, and `lib.rs` registers all commands from `fs_ops`.

Constraint: pure internal refactoring. No Tauri command signature, frontend contract, or observable behavior may change (`skip_specs: true`).

## Goals / Non-Goals

**Goals:**

- Every test lives in the module whose code it exercises.
- `fs_preview` becomes a directory module with one file per preview pipeline.
- All `crate::fs_preview::*` and `crate::fs_ops::*` import paths used elsewhere keep working unchanged.
- `cargo check` and `cargo test` (Rust suite) pass with the same test count and outcomes.

**Non-Goals:**

- No new tests, no behavior fixes, no signature changes, no frontend edits.
- No further splitting of `fs_ops.rs` command code itself (workspace/external commands stay).
- No changelog or spec updates.

## Decisions

**D1 — `fs_preview` becomes a directory module, not sibling flat files.**
`src/fs_preview.rs` → `src/fs_preview/` with `mod.rs`, `image.rs`, `spreadsheet.rs`, `pandoc.rs`. Rationale: every existing `crate::fs_preview::X` path and the `pub use crate::fs_preview::*` in `fs_ops.rs` keep resolving through `mod.rs` re-exports, so consumers (`fs_read.rs`, `fs_ops.rs`, `lib.rs`) need zero import churn. Sibling files (`fs_preview_image.rs`, ...) would force renaming paths across the crate for no ownership gain.

**D2 — Shared helpers stay in `mod.rs`; pipelines own their code.**
- `mod.rs`: module docs, `mod image; mod spreadsheet; mod pandoc;` plus `pub use` re-exports, and the three genuinely cross-cutting helpers: `binary_file_extension_for_path`, `looks_like_text` (file-kind detection, consumed by `fs_read.rs` and not image-specific) and `preview_srcdoc_csp_meta` (CSP meta injected by both spreadsheet and pandoc decoration).
- `image.rs`: `image_mime_type_for_path`, `read_image_data_url` command. No existing test covers this pipeline (verified: no test references `read_image_data_url`), so `image.rs` ships without a test module.
- `spreadsheet.rs`: `spreadsheet_input_format_for_path`, `escape_html`, `spreadsheet_column_label`, `spreadsheet_cell_text`, `render_spreadsheet_sheet_html`, `decorate_spreadsheet_preview_html`, `build_spreadsheet_preview_script`, `render_spreadsheet_preview_html_sync`, `render_spreadsheet_preview_html` command.
- `pandoc.rs`: `pandoc_input_format_for_path`, `unwrap_pandoc_list_blockquotes`, the HTML-scanning helpers (`find_*`, `inject_into_head`, `is_page_break_tag`, ...), `inject_page_break_sentinels`, `PAGE_BREAK_SENTINEL`, `split_body_on_page_breaks`, `xml_attr_u32`, `parse_pg_sz_px`, `docx_page_size_px`, `wrap_body_contents`, `decorate_pandoc_html`, `decorate_pandoc_preview_html`, `pandoc_binary_candidates`, `resolve_pandoc_binary`, `TempDocxGuard`, `docx_with_page_break_sentinels`, `render_pandoc_preview_html_sync`, `render_pandoc_preview_html` command.

Items used only inside one pipeline become private to that file (e.g. `escape_html`, the `find_*` scanners) unless a test needs them; tests reach them via `super::`.

**D3 — Shared test helpers move to `lib.rs` next to `workspace_test_guard()`.**
`make_temp_dir()` and `activate_workspace()` are needed by the test modules of `fs_mutation`, `fs_list`, `note_extraction`, `fs_read` and `fs_ops`. Duplicating the pair five times contradicts the repo's "delete duplicated logic" rule; a new helper file would be a cosmetic extraction. Precedent exists: `lib.rs` already hosts the `#[cfg(test)] pub(crate) fn workspace_test_guard()`. Add the two helpers as `#[cfg(test)] pub(crate)` functions in `lib.rs`, colocated with `workspace_test_guard`.

**D4 — Test relocation map (from `fs_ops.rs`'s `mod tests`).**
- `fs_mutation.rs`: `create_entry_renames_on_conflict`, `create_entry_rejects_reserved_windows_names`, `duplicate_file_creates_copy`, `move_entry_renames_on_conflict`, `trash_entry_moves_file_to_trash_folder`, `rename_entry_changes_name`, `rename_entry_rejects_invalid_name_characters`, `copy_entry_works_for_files`.
- `fs_list.rs`: `list_tree_excludes_internal_files`, `list_tree_excludes_hidden_directories`, `list_tree_respects_gitignore_and_tomosonaignore`, `list_tree_excludes_hidden_files`, `list_markdown_files_is_recursive`, `list_markdown_files_respects_ignore_rules`, `children_mark_protected_markdown_pages` (tests `fs_list::collect_children`).
- `note_extraction.rs`: `inline_note_seeds_heading_and_never_overwrites_existing_files`, `create_extracted_note_writes_content_next_to_source`, `create_extracted_note_renames_on_conflict`, `create_extracted_note_rejects_non_markdown_sources`.
- `fs_read.rs`: `is_text_file_detects_text_and_binary_samples`, `read_pdf_data_url_returns_a_browser_safe_data_uri`, `read_pdf_data_url_rejects_path_outside_workspace`.
- `fs_preview/image.rs`: image/data-URL-related tests, if any.
- `fs_preview/spreadsheet.rs`: `spreadsheet_column_labels_follow_excel_conventions`, `spreadsheet_sheet_preview_renders_tabs_and_absolute_coordinates`, `decorate_spreadsheet_preview_html_injects_preview_csp_meta`.
- `fs_preview/pandoc.rs`: `pandoc_input_format_maps_supported_extensions`, `preview_srcdoc_csp_meta_allows_inline_preview_assets` (CSP helper lives in `mod.rs`; test stays with its consumers — placed in `pandoc.rs` alongside the other decoration tests), `decorate_pandoc_html_*` (3), `inject_page_break_sentinels_marks_page_breaks_only`, `decorate_pandoc_html_splits_body_into_pages_on_sentinels`, `docx_with_page_break_sentinels_*` (2), `parse_pg_sz_px_reads_last_page_size_in_px`, `mermaid_docx_fixture_*` (2), `unwrap_pandoc_list_blockquotes_removes_list_quote_wrappers`.
- `fs_ops.rs` keeps only: `open_path_external_rejects_path_outside_workspace`, `reveal_in_file_manager_rejects_path_outside_workspace`, `sanitize_external_url_*` (3), `open_external_url_rejects_invalid_scheme`.

Tests move verbatim; only their `use super::{...}` / `use crate::...` import lists adapt to the new module. The inline fixture builders (zip/docx writers for `docx_with_page_break_sentinels` tests) move with the tests that use them; the binary fixture file `tests/fixtures/docx/mermaid.docx` stays where it is — the mermaid tests resolve it via `env!("CARGO_MANIFEST_DIR")`, which is manifest-relative and unaffected by the test's module location.

Note: the existing `src/docx/` module (markdown-to-docx conversion, used by `lib.rs` via `convert_markdown_to_docx`) is a separate concern from `fs_preview/pandoc.rs`'s docx-reading pipeline. This change does not merge or move it; the naming proximity is documented here so the implementer does not conflate the two.

## Risks / Trade-offs

- [Visibility breakage: a helper made private in a pipeline file is still referenced elsewhere] → Verify with `cargo check` after the move; keep an item `pub(crate)` when another module legitimately uses it, and private only when provably local.
- [A moved test silently stops running (name collision or module path error)] → Compare `cargo test` count before/after; identical suite size and outcomes is the acceptance gate.
- [Workspace-activation tests race each other] → All moved tests keep using the same `workspace_test_guard()` mutex through the shared helper; no parallelism change.
- [Directory-module conversion touches `git mv` history] → Move `fs_preview.rs` to `fs_preview/mod.rs` in one commit step so blame follows the rename.

## Migration Plan

Single-branch refactor, no deployment impact: mechanical moves verified by `cargo check --no-default-features` and the full `cargo test` run at each task boundary. Rollback is reverting the branch.

## Open Questions

None material. The only naming freedom (file names inside `fs_preview/`) follows the pipeline names already documented in the module header.
