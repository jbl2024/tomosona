use base64::{engine::general_purpose::STANDARD, Engine};
#[cfg(windows)]
use std::os::windows::fs::MetadataExt;
use std::{
    fs,
    io::Read,
    path::{Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};

use ignore::gitignore::{Gitignore, GitignoreBuilder};
use rfd::FileDialog;
use serde::{Deserialize, Serialize};

use crate::editor_sync::record_workspace_mutation_write_from_disk;
use crate::fs_mutation::resolve_destination;
use crate::{
    active_workspace_root, clear_active_workspace, note_link_target, set_active_workspace,
    workspace_watch, AppError, Result,
};

// Preview rendering (images, spreadsheets, pandoc) lives in fs_preview.
pub use crate::fs_preview::*;
// File reading commands live in fs_read.
pub use crate::fs_read::*;
// Workspace listing lives in fs_list.
pub use crate::fs_list::*;
// Filesystem mutations live in fs_mutation.
pub use crate::fs_mutation::*;
// Note extraction lives in note_extraction.
pub use crate::note_extraction::*;

pub(crate) const TRASH_DIR_NAME: &str = ".tomosona-trash";
pub(crate) const INTERNAL_DIR_NAME: &str = ".tomosona";
pub(crate) const DB_FILE_NAME: &str = "tomosona.sqlite";
pub(crate) const GITIGNORE_FILE_NAME: &str = ".gitignore";
pub(crate) const TOMOSONA_IGNORE_FILE_NAME: &str = ".tomosonaignore";
#[cfg(windows)]
const FILE_ATTRIBUTE_HIDDEN: u32 = 0x2;

#[derive(Debug, Clone, Serialize)]
pub struct TreeNode {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub is_markdown: bool,
    pub has_children: bool,
    #[serde(rename = "isProtected")]
    pub is_protected: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct FileMetadata {
    pub created_at_ms: Option<i64>,
    pub updated_at_ms: Option<i64>,
}

#[derive(Debug, Clone, Copy, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ConflictStrategy {
    Fail,
    Rename,
    Overwrite,
}

#[derive(Debug, Clone, Copy, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum EntryKind {
    File,
    Folder,
}

pub(crate) fn normalize_existing_dir(path: &str) -> Result<PathBuf> {
    let pb = PathBuf::from(path);
    if pb.as_os_str().is_empty() || !pb.is_dir() {
        return Err(AppError::InvalidPath);
    }
    Ok(pb)
}

pub(crate) fn normalize_path(path: &str) -> Result<PathBuf> {
    let pb = PathBuf::from(path);
    if pb.as_os_str().is_empty() {
        return Err(AppError::InvalidPath);
    }
    Ok(pb)
}

pub(crate) fn normalize_existing_path(path: &str) -> Result<PathBuf> {
    let pb = PathBuf::from(path);
    if pb.as_os_str().is_empty() || !pb.exists() {
        return Err(AppError::InvalidPath);
    }
    Ok(pb)
}

pub(crate) fn ensure_within_root(root: &Path, path: &Path) -> Result<()> {
    let root_canonical = fs::canonicalize(root)?;
    let path_canonical = fs::canonicalize(path)?;

    if !path_canonical.starts_with(&root_canonical) {
        return Err(AppError::InvalidPath);
    }
    Ok(())
}

pub(crate) fn ensure_parent_within_root(root: &Path, path: &Path) -> Result<()> {
    let Some(parent) = path.parent() else {
        return Err(AppError::InvalidPath);
    };

    let root_canonical = fs::canonicalize(root)?;
    let parent_canonical = fs::canonicalize(parent)?;

    if !parent_canonical.starts_with(&root_canonical) {
        return Err(AppError::InvalidPath);
    }
    Ok(())
}

pub(crate) fn validate_name(name: &str) -> Result<String> {
    let trimmed = name.trim();
    if trimmed.is_empty() || trimmed == "." || trimmed == ".." {
        return Err(AppError::InvalidName);
    }

    if trimmed.contains('/') || trimmed.contains('\\') {
        return Err(AppError::InvalidName);
    }

    if trimmed
        .chars()
        .any(|ch| matches!(ch, '<' | '>' | ':' | '"' | '|' | '?' | '*') || ch.is_control())
    {
        return Err(AppError::InvalidName);
    }

    if trimmed.ends_with('.') || trimmed.ends_with(' ') {
        return Err(AppError::InvalidName);
    }

    let lower = trimmed.to_ascii_lowercase();
    if matches!(
        lower.as_str(),
        "con"
            | "prn"
            | "aux"
            | "nul"
            | "com1"
            | "com2"
            | "com3"
            | "com4"
            | "com5"
            | "com6"
            | "com7"
            | "com8"
            | "com9"
            | "lpt1"
            | "lpt2"
            | "lpt3"
            | "lpt4"
            | "lpt5"
            | "lpt6"
            | "lpt7"
            | "lpt8"
            | "lpt9"
    ) {
        return Err(AppError::InvalidName);
    }

    if trimmed.len() > 255 {
        return Err(AppError::InvalidName);
    }

    Ok(trimmed.to_string())
}


#[tauri::command]
pub fn select_working_folder(app_handle: tauri::AppHandle) -> Result<Option<String>> {
    let Some(path) = FileDialog::new().pick_folder() else {
        return Ok(None);
    };
    let canonical = set_active_workspace(&path.to_string_lossy())?;
    workspace_watch::start_workspace_watcher(app_handle, canonical.clone())?;
    Ok(Some(canonical.to_string_lossy().to_string()))
}

#[tauri::command]
pub fn import_asset_files() -> Result<Vec<String>> {
    let root = active_workspace_root()?;
    let Some(sources) = FileDialog::new().pick_files() else {
        return Ok(Vec::new());
    };

    let assets_dir = root.join("assets");
    fs::create_dir_all(&assets_dir)?;
    let mut imported = Vec::with_capacity(sources.len());

    for source in sources {
        if !source.is_file() {
            continue;
        }
        let file_name = source.file_name().ok_or(AppError::InvalidPath)?;
        let destination =
            resolve_destination(assets_dir.join(file_name), ConflictStrategy::Rename, false)?;
        fs::copy(&source, &destination)?;
        imported.push(destination.to_string_lossy().to_string());
    }

    Ok(imported)
}

#[tauri::command]
pub fn clear_working_folder() -> Result<()> {
    workspace_watch::stop_workspace_watcher()?;
    clear_active_workspace()
}

#[tauri::command]
pub fn set_working_folder(path: String, app_handle: tauri::AppHandle) -> Result<String> {
    let canonical = set_active_workspace(&path)?;
    workspace_watch::start_workspace_watcher(app_handle, canonical.clone())?;
    Ok(canonical.to_string_lossy().to_string())
}

#[tauri::command]
pub fn open_path_external(path: String) -> Result<()> {
    let root = active_workspace_root()?;
    let pb = normalize_existing_path(&path)?;
    ensure_within_root(&root, &pb)?;
    open::that_detached(pb).map_err(|_| AppError::OperationFailed)?;
    Ok(())
}

fn sanitize_external_url(raw: &str) -> Result<String> {
    let value = raw.trim();
    if value.is_empty() {
        return Err(AppError::InvalidPath);
    }

    if value.chars().any(|ch| ch.is_control()) {
        return Err(AppError::InvalidPath);
    }

    let lower = value.to_ascii_lowercase();
    let is_http = lower.starts_with("http://");
    let is_https = lower.starts_with("https://");
    let is_mailto = lower.starts_with("mailto:");

    if !is_http && !is_https && !is_mailto {
        return Err(AppError::InvalidPath);
    }

    if is_http || is_https {
        let scheme_len = if is_https {
            "https://".len()
        } else {
            "http://".len()
        };
        let host = value[scheme_len..]
            .split(['/', '?', '#'])
            .next()
            .unwrap_or("");
        if host.trim().is_empty() {
            return Err(AppError::InvalidPath);
        }
    } else if value["mailto:".len()..].trim().is_empty() {
        return Err(AppError::InvalidPath);
    }

    Ok(value.to_string())
}

#[tauri::command]
pub fn open_external_url(url: String) -> Result<()> {
    let safe_url = sanitize_external_url(&url)?;
    open::that_detached(safe_url).map_err(|_| AppError::OperationFailed)?;
    Ok(())
}

#[tauri::command]
pub fn reveal_in_file_manager(path: String) -> Result<()> {
    let root = active_workspace_root()?;
    let pb = normalize_existing_path(&path)?;
    ensure_within_root(&root, &pb)?;
    let target = if pb.is_dir() {
        pb
    } else {
        pb.parent().ok_or(AppError::InvalidPath)?.to_path_buf()
    };
    open::that_detached(target).map_err(|_| AppError::OperationFailed)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use std::{
        fs,
        io::{Read, Write},
        path::{Path, PathBuf},
        time::{SystemTime, UNIX_EPOCH},
    };

    use crate::editor_sync::recent_internal_write_for;
    use calamine::Data;
    use zip::{write::SimpleFileOptions, ZipArchive, ZipWriter};

    use super::{
        copy_entry, create_entry, create_extracted_note, create_inline_note, duplicate_entry,
        is_text_file, list_children, list_markdown_files, move_entry, open_external_url,
        open_path_external, read_pdf_data_url, read_text_file, rename_entry,
        reveal_in_file_manager, sanitize_external_url, trash_entry, ConflictStrategy, EntryKind,
    };
    use crate::fs_preview::{
        decorate_pandoc_html, decorate_spreadsheet_preview_html, docx_page_size_px,
        docx_with_page_break_sentinels, inject_page_break_sentinels, pandoc_input_format_for_path,
        parse_pg_sz_px, preview_srcdoc_csp_meta, render_pandoc_preview_html_sync,
        render_spreadsheet_sheet_html, resolve_pandoc_binary, spreadsheet_column_label,
        unwrap_pandoc_list_blockquotes, PAGE_BREAK_SENTINEL,
    };

    fn make_temp_dir() -> PathBuf {
        let timestamp = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("clock")
            .as_nanos();
        let dir = std::env::temp_dir().join(format!("tomosona-fsops-test-{timestamp}"));
        fs::create_dir_all(&dir).expect("create test dir");
        dir
    }

    fn activate_workspace(root: &Path) -> std::sync::MutexGuard<'static, ()> {
        let guard = crate::workspace_test_guard();
        crate::set_active_workspace(&root.to_string_lossy()).expect("set active workspace");
        guard
    }

    #[test]
    fn inline_note_seeds_heading_and_never_overwrites_existing_files() {
        let dir = make_temp_dir();
        let _guard = activate_workspace(&dir);
        let root = dir.to_string_lossy().to_string();
        let path = create_inline_note(root.clone(), "Fresh Idea".into()).expect("create note");
        assert_eq!(fs::read_to_string(&path).unwrap(), "# Fresh Idea");
        assert!(create_inline_note(root.clone(), "Fresh Idea.md".into()).is_err());
        assert_eq!(fs::read_to_string(&path).unwrap(), "# Fresh Idea");
        assert!(create_inline_note(root.clone(), "../escape".into()).is_err());
        assert!(create_inline_note(root, "CON".into()).is_err());
        let outside = make_temp_dir();
        assert!(
            create_inline_note(outside.to_string_lossy().to_string(), "Outside".into()).is_err()
        );
        assert!(!outside.join("Outside.md").exists());
        fs::remove_dir_all(outside).expect("cleanup outside");
        fs::remove_dir_all(dir).expect("cleanup");
    }

    #[test]
    fn create_entry_renames_on_conflict() {
        let dir = make_temp_dir();
        let _guard = activate_workspace(&dir);
        let root = dir.to_string_lossy().to_string();

        let first = create_entry(
            root.clone(),
            "note.md".to_string(),
            EntryKind::File,
            ConflictStrategy::Rename,
        )
        .expect("create first");

        let second = create_entry(
            root.clone(),
            "note.md".to_string(),
            EntryKind::File,
            ConflictStrategy::Rename,
        )
        .expect("create second");

        assert!(first.ends_with("note.md"));
        assert!(second.ends_with("note (1).md"));
        fs::remove_dir_all(dir).expect("cleanup");
    }

    #[test]
    fn pandoc_input_format_maps_supported_extensions() {
        assert_eq!(
            pandoc_input_format_for_path(Path::new("report.docx")),
            Some("docx")
        );
        assert_eq!(pandoc_input_format_for_path(Path::new("sheet.xlsx")), None);
        assert_eq!(
            pandoc_input_format_for_path(Path::new("notes.odt")),
            Some("odt")
        );
        assert_eq!(pandoc_input_format_for_path(Path::new("image.png")), None);
    }

    #[test]
    fn spreadsheet_column_labels_follow_excel_conventions() {
        assert_eq!(spreadsheet_column_label(0), "A");
        assert_eq!(spreadsheet_column_label(25), "Z");
        assert_eq!(spreadsheet_column_label(26), "AA");
    }

    #[test]
    fn spreadsheet_sheet_preview_renders_tabs_and_absolute_coordinates() {
        let mut range = calamine::Range::new((1, 1), (2, 2));
        range.set_value((1, 1), Data::String("Alpha & Beta".to_string()));
        range.set_value((2, 2), Data::String("Gamma".to_string()));

        let html = render_spreadsheet_sheet_html(0, "Summary & More", &range);

        assert!(html.contains("data-spreadsheet-sheet"));
        assert!(html.contains("data-sheet-id=\"sheet-0\""));
        assert!(html.contains("Summary &amp; More"));
        assert!(html.contains("<th scope=\"col\">B</th>"));
        assert!(html.contains("<th scope=\"col\">C</th>"));
        assert!(!html.contains("This sheet is empty."));
        assert!(html.contains("Alpha &amp; Beta"));
        assert!(html.contains("Gamma"));
        assert!(html.contains("R2C2"));
        assert!(html.contains("<th scope=\"row\" class=\"spreadsheet-row-header\">2</th>"));
        assert!(html.contains("<th scope=\"row\" class=\"spreadsheet-row-header\">3</th>"));
    }

    #[test]
    fn preview_srcdoc_csp_meta_allows_inline_preview_assets() {
        let csp = preview_srcdoc_csp_meta();

        assert!(csp.contains("style-src 'unsafe-inline'"));
        assert!(csp.contains("script-src 'unsafe-inline'"));
        assert!(csp.contains("img-src 'self' data:"));
        assert!(csp.contains("media-src data:"));
    }

    #[test]
    fn decorate_pandoc_html_injects_preview_csp_meta() {
        let html = "<!DOCTYPE html><html><head><meta charset=\"utf-8\"></head><body><main>Preview</main></body></html>".to_string();

        let decorated = decorate_pandoc_html(html, "Preview", None);

        assert!(decorated.contains("http-equiv=\"Content-Security-Policy\""));
        assert!(decorated.contains("style-src 'unsafe-inline'"));
        assert!(decorated.contains("script-src 'unsafe-inline'"));
        assert!(decorated.contains("<meta name=\"color-scheme\" content=\"light dark\">"));
        assert!(decorated.contains("<title>Preview</title>"));
    }

    #[test]
    fn decorate_pandoc_html_handles_body_attributes() {
        let html = "<!DOCTYPE html><html><head><meta charset=\"utf-8\"></head><body class=\"doc\" data-kind=\"pandoc\"><main>Preview</main></body></html>".to_string();

        let decorated = decorate_pandoc_html(html, "Preview", None);

        assert!(decorated.contains("<body class=\"doc\" data-kind=\"pandoc\"><div class=\"pandoc-preview-shell\"><article class=\"pandoc-preview\">"));
        assert!(decorated.contains("<main>Preview</main>"));
        assert!(decorated.contains("</article></div></body>"));
    }

    #[test]
    fn decorate_pandoc_html_renders_white_page_without_preserved_whitespace() {
        let html = "<!DOCTYPE html><html><head><meta charset=\"utf-8\"></head><body><p>Hello</p></body></html>".to_string();

        let decorated = decorate_pandoc_html(html, "Preview", None);

        // The preview reads as a white sheet of paper on a muted backdrop.
        assert!(decorated.contains("background: #ffffff;"));
        assert!(decorated.contains("box-shadow:"));
        assert!(decorated.contains("padding: 3rem 4rem;"));
        // Pandoc's standalone template sets body { max-width: 36em; padding: 50px };
        // the html body override keeps the sheet full-width and centered.
        assert!(decorated.contains("html body {"));
        assert!(decorated.contains("max-width: none;"));
        assert!(decorated.contains("scrollbar-gutter: stable both-edges;"));
        // Pandoc emits one block per source line; preserving whitespace would
        // turn each of those newlines into an extra rendered blank line.
        assert!(!decorated.contains("white-space: pre-wrap"));
        assert!(!decorated.contains("white-space: break-spaces"));
        assert!(decorated.contains("overflow-wrap: break-word;"));
    }

    #[test]
    fn inject_page_break_sentinels_marks_page_breaks_only() {
        let xml = "<w:p><w:r><w:t>a</w:t><w:br w:type=\"page\"/><w:br/><w:lastRenderedPageBreak/><w:t>b</w:t></w:r></w:p>";

        let (output, count) = inject_page_break_sentinels(xml);

        assert_eq!(count, 2);
        assert_eq!(output.matches(PAGE_BREAK_SENTINEL).count(), 2);
        // Soft line breaks are preserved untouched.
        assert!(output.contains("<w:br/>"));
    }

    #[test]
    fn decorate_pandoc_html_splits_body_into_pages_on_sentinels() {
        let html = "<!DOCTYPE html><html><head><meta charset=\"utf-8\"></head><body><p>one</p><p>\u{E000}</p><p>two</p><p>\u{E000}</p></body></html>".to_string();

        let decorated = decorate_pandoc_html(html, "Preview", None);

        assert_eq!(decorated.matches("<article class=\"pandoc-preview\">").count(), 2);
        assert_eq!(decorated.matches("<div class=\"pandoc-preview-shell\">").count(), 1);
        assert!(decorated.contains("<p>one</p>"));
        assert!(decorated.contains("<p>two</p>"));
        assert!(!decorated.contains(PAGE_BREAK_SENTINEL));
    }

    #[test]
    fn docx_with_page_break_sentinels_writes_temp_copy_without_touching_original() {
        let dir = make_temp_dir();
        let docx = dir.join("sample.docx");
        let document_xml = b"<?xml version=\"1.0\"?><w:document xmlns:w=\"http://schemas.openxmlformats.org/wordprocessingml/2006/main\"><w:body><w:p><w:r><w:br w:type=\"page\"/></w:r></w:p></w:body></w:document>";
        {
            let file = fs::File::create(&docx).expect("create docx");
            let mut zip = ZipWriter::new(file);
            let options = SimpleFileOptions::default()
                .compression_method(zip::CompressionMethod::Deflated);
            zip.start_file("word/document.xml", options).expect("start entry");
            zip.write_all(document_xml).expect("write entry");
            zip.finish().expect("finish zip");
        }

        let (temp_path, guard) = docx_with_page_break_sentinels(&docx)
            .expect("sentinel pass")
            .expect("docx has a page break");

        assert!(temp_path.exists());
        assert_ne!(temp_path, docx);
        let temp_file = fs::File::open(&temp_path).expect("open temp docx");
        let mut archive = ZipArchive::new(temp_file).expect("open temp zip");
        let mut xml = String::new();
        archive
            .by_name("word/document.xml")
            .expect("read document.xml")
            .read_to_string(&mut xml)
            .expect("decode xml");
        assert!(xml.contains(PAGE_BREAK_SENTINEL));
        assert!(!xml.contains("w:type=\"page\""));

        drop(guard);
        assert!(!temp_path.exists());

        // The original file still contains the untouched page break.
        let original = fs::File::open(&docx).expect("open original docx");
        let mut archive = ZipArchive::new(original).expect("open original zip");
        let mut xml = String::new();
        archive
            .by_name("word/document.xml")
            .expect("read original document.xml")
            .read_to_string(&mut xml)
            .expect("decode original xml");
        assert!(xml.contains("w:type=\"page\""));
        assert!(!xml.contains(PAGE_BREAK_SENTINEL));

        fs::remove_dir_all(dir).ok();
    }

    #[test]
    fn docx_with_page_break_sentinels_returns_none_without_breaks() {
        let dir = make_temp_dir();
        let docx = dir.join("plain.docx");
        let document_xml = b"<?xml version=\"1.0\"?><w:document xmlns:w=\"http://schemas.openxmlformats.org/wordprocessingml/2006/main\"><w:body><w:p><w:r><w:br/></w:r></w:p></w:body></w:document>";
        {
            let file = fs::File::create(&docx).expect("create docx");
            let mut zip = ZipWriter::new(file);
            let options = SimpleFileOptions::default()
                .compression_method(zip::CompressionMethod::Deflated);
            zip.start_file("word/document.xml", options).expect("start entry");
            zip.write_all(document_xml).expect("write entry");
            zip.finish().expect("finish zip");
        }

        assert!(docx_with_page_break_sentinels(&docx).expect("sentinel pass").is_none());

        fs::remove_dir_all(dir).ok();
    }

    #[test]
    fn parse_pg_sz_px_reads_last_page_size_in_px() {
        // Section-level pgSz first, body-level last (wins). 12240x15840 twips
        // = US Letter = 816x1056 px at 96dpi.
        let xml = "<w:sectPr><w:pgSz w:w=\"11906\" w:h=\"16838\"/></w:sectPr>\
                   <w:sectPr><w:pgSz w:h=\"15840\" w:w=\"12240\"/></w:sectPr>";
        assert_eq!(parse_pg_sz_px(xml), Some((816, 1056)));
        assert_eq!(parse_pg_sz_px("<w:body/>"), None);
    }

    #[test]
    fn mermaid_docx_fixture_exposes_letter_page_size() {
        let fixture = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/docx/mermaid.docx");
        if !fixture.exists() {
            return;
        }

        assert_eq!(
            docx_page_size_px(&fixture).expect("page size"),
            Some((816, 1056))
        );
    }

    #[test]
    fn mermaid_docx_fixture_renders_with_page_metrics_and_no_explicit_breaks() {
        let fixture = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/docx/mermaid.docx");
        if !fixture.exists() || resolve_pandoc_binary().is_none() {
            return;
        }

        let workspace = fixture
            .parent()
            .and_then(|p| p.parent())
            .and_then(|p| p.parent())
            .expect("src-tauri dir")
            .to_path_buf();
        let _guard = activate_workspace(&workspace);

        let html = render_pandoc_preview_html_sync(fixture.to_string_lossy().to_string())
            .expect("render fixture");

        // The fixture has no explicit page breaks: one sheet, but the page
        // metrics are embedded so the frontend can paginate by page height.
        assert!(html.contains("data-page-w=\"816\""));
        assert!(html.contains("data-page-h=\"1056\""));
        assert_eq!(html.matches("<article class=\"pandoc-preview\">").count(), 1);
        assert!(!html.contains(PAGE_BREAK_SENTINEL));
    }

    #[test]
    fn decorate_spreadsheet_preview_html_injects_preview_csp_meta() {
        let html = "<!DOCTYPE html><html><head><meta charset=\"utf-8\"></head><body><main data-spreadsheet-preview>Preview</main></body></html>".to_string();

        let decorated = decorate_spreadsheet_preview_html(html, "Spreadsheet preview");

        assert!(decorated.contains("http-equiv=\"Content-Security-Policy\""));
        assert!(decorated.contains("style-src 'unsafe-inline'"));
        assert!(decorated.contains("script-src 'unsafe-inline'"));
        assert!(decorated.contains("<title>Spreadsheet preview</title>"));
    }

    #[test]
    fn unwrap_pandoc_list_blockquotes_removes_list_quote_wrappers() {
        let html = "<ul><li><blockquote><p>Mode: challenge</p></blockquote></li><li><blockquote><p><strong>Rounds</strong>: 2</p></blockquote></li></ul>";

        let normalized = unwrap_pandoc_list_blockquotes(html.to_string());

        assert_eq!(
            normalized,
            "<ul><li><p>Mode: challenge</p></li><li><p><strong>Rounds</strong>: 2</p></li></ul>"
        );
        assert!(!normalized.contains("<blockquote>"));
    }

    #[test]
    fn duplicate_file_creates_copy() {
        let dir = make_temp_dir();
        let _guard = activate_workspace(&dir);
        let source = dir.join("doc.md");
        fs::write(&source, "hello").expect("write source");

        let duplicated = duplicate_entry(
            source.to_string_lossy().to_string(),
            ConflictStrategy::Rename,
        )
        .expect("duplicate");

        let copied_content = read_text_file(duplicated).expect("read duplicated");
        assert_eq!(copied_content, "hello");
        fs::remove_dir_all(dir).expect("cleanup");
    }

    #[test]
    fn is_text_file_detects_text_and_binary_samples() {
        let dir = make_temp_dir();
        let _guard = activate_workspace(&dir);
        let text_path = dir.join("script.ts");
        let binary_path = dir.join("image.png");
        fs::write(&text_path, "const value = 1;\n").expect("write text");
        fs::write(&binary_path, [0, 159, 146, 150]).expect("write binary");

        assert!(is_text_file(text_path.to_string_lossy().to_string()).expect("text"));
        assert!(!is_text_file(binary_path.to_string_lossy().to_string()).expect("binary"));
        fs::remove_dir_all(dir).expect("cleanup");
    }

    #[test]
    fn move_entry_renames_on_conflict() {
        let dir = make_temp_dir();
        let _guard = activate_workspace(&dir);
        let source = dir.join("a.md");
        let destination_dir = dir.join("dest");

        fs::create_dir_all(&destination_dir).expect("create dest");
        fs::write(&source, "a").expect("write source");
        fs::write(destination_dir.join("a.md"), "existing").expect("write existing");

        let moved = move_entry(
            source.to_string_lossy().to_string(),
            destination_dir.to_string_lossy().to_string(),
            ConflictStrategy::Rename,
        )
        .expect("move");

        assert!(moved.ends_with("a (1).md"));
        fs::remove_dir_all(dir).expect("cleanup");
    }

    #[test]
    fn trash_entry_moves_file_to_trash_folder() {
        let dir = make_temp_dir();
        let _guard = activate_workspace(&dir);
        let source = dir.join("to-delete.md");
        fs::write(&source, "delete me").expect("write source");

        let trashed = trash_entry(source.to_string_lossy().to_string()).expect("trash");

        assert!(trashed.contains(".tomosona-trash"));
        assert!(PathBuf::from(trashed).exists());
        assert!(!source.exists());
        fs::remove_dir_all(dir).expect("cleanup");
    }

    #[test]
    fn list_tree_excludes_internal_files() {
        let dir = make_temp_dir();
        let _guard = activate_workspace(&dir);
        let root = dir.as_path();
        fs::write(root.join("doc.md"), "x").expect("write md");
        fs::write(root.join("tomosona.sqlite"), "legacy db").expect("write legacy db");
        fs::create_dir_all(root.join(".tomosona")).expect("internal dir");
        fs::write(root.join(".tomosona").join("tomosona.sqlite"), "db").expect("write db");
        fs::create_dir_all(root.join(".tomosona-trash")).expect("trash dir");

        let tree = list_children(root.to_string_lossy().to_string()).expect("list tree");
        assert_eq!(tree.len(), 1);
        assert_eq!(tree[0].name, "doc.md");
        fs::remove_dir_all(dir).expect("cleanup");
    }

    #[test]
    fn list_tree_excludes_hidden_directories() {
        let dir = make_temp_dir();
        let _guard = activate_workspace(&dir);
        let root = dir.as_path();
        fs::create_dir_all(root.join(".git")).expect("git dir");
        fs::create_dir_all(root.join(".obsidian")).expect("hidden dir");
        fs::create_dir_all(root.join("notes")).expect("visible dir");

        let tree = list_children(root.to_string_lossy().to_string()).expect("list tree");
        let names: Vec<String> = tree.into_iter().map(|node| node.name).collect();
        assert_eq!(names, vec!["notes".to_string()]);
        fs::remove_dir_all(dir).expect("cleanup");
    }

    #[test]
    fn list_tree_respects_gitignore_and_tomosonaignore() {
        let dir = make_temp_dir();
        let _guard = activate_workspace(&dir);
        let root = dir.as_path();
        fs::write(root.join(".gitignore"), "ignored.md\n").expect("write gitignore");
        fs::write(root.join(".tomosonaignore"), "secret/\n").expect("write tomosonaignore");
        fs::create_dir_all(root.join("secret")).expect("create secret dir");
        fs::write(root.join("visible.md"), "x").expect("write visible");
        fs::write(root.join("ignored.md"), "x").expect("write ignored");
        fs::write(root.join("secret").join("hidden.md"), "x").expect("write hidden");

        let tree = list_children(root.to_string_lossy().to_string()).expect("list tree");
        let names: Vec<String> = tree.into_iter().map(|node| node.name).collect();
        assert_eq!(names, vec!["visible.md".to_string()]);
        fs::remove_dir_all(dir).expect("cleanup");
    }

    #[test]
    fn list_tree_excludes_hidden_files() {
        let dir = make_temp_dir();
        let _guard = activate_workspace(&dir);
        let root = dir.as_path();
        fs::write(root.join(".DS_Store"), "x").expect("write hidden file");
        fs::write(root.join("visible.md"), "x").expect("write visible");

        let tree = list_children(root.to_string_lossy().to_string()).expect("list tree");
        let names: Vec<String> = tree.into_iter().map(|node| node.name).collect();
        assert_eq!(names, vec!["visible.md".to_string()]);
        fs::remove_dir_all(dir).expect("cleanup");
    }

    #[test]
    fn list_markdown_files_is_recursive() {
        let dir = make_temp_dir();
        let _guard = activate_workspace(&dir);
        let root = dir.as_path();
        let nested = root.join("docs");
        fs::create_dir_all(&nested).expect("mkdir");
        fs::write(root.join("a.md"), "x").expect("write a");
        fs::write(nested.join("b.markdown"), "x").expect("write b");
        fs::write(nested.join("c.txt"), "x").expect("write c");
        fs::create_dir_all(root.join(".tomosona")).expect("internal dir");
        fs::write(root.join(".tomosona").join("hidden.md"), "x").expect("write hidden");

        let files = list_markdown_files().expect("list markdown");
        assert_eq!(
            files,
            vec!["a.md".to_string(), "docs/b.markdown".to_string()]
        );
        fs::remove_dir_all(dir).expect("cleanup");
    }

    #[test]
    fn list_markdown_files_respects_ignore_rules() {
        let dir = make_temp_dir();
        let _guard = activate_workspace(&dir);
        let root = dir.as_path();
        let nested = root.join("docs");
        fs::create_dir_all(&nested).expect("mkdir");
        fs::create_dir_all(root.join("private")).expect("mkdir private");
        fs::write(root.join(".gitignore"), "docs/skip.md\n").expect("write gitignore");
        fs::write(root.join(".tomosonaignore"), "private/**\n").expect("write tomosonaignore");
        fs::write(root.join("a.md"), "x").expect("write a");
        fs::write(nested.join("ok.md"), "x").expect("write ok");
        fs::write(nested.join("skip.md"), "x").expect("write skip");
        fs::write(root.join("private").join("secret.md"), "x").expect("write secret");

        let files = list_markdown_files().expect("list markdown");
        assert_eq!(files, vec!["a.md".to_string(), "docs/ok.md".to_string()]);
        fs::remove_dir_all(dir).expect("cleanup");
    }

    #[test]
    fn rename_entry_changes_name() {
        let dir = make_temp_dir();
        let _guard = activate_workspace(&dir);
        let source = dir.join("old.md");
        fs::write(&source, "content").expect("write source");

        let renamed = rename_entry(
            source.to_string_lossy().to_string(),
            "new.md".to_string(),
            ConflictStrategy::Rename,
        )
        .expect("rename");

        assert!(renamed.ends_with("new.md"));
        assert!(!source.exists());
        assert!(recent_internal_write_for(&renamed).is_some());
        fs::remove_dir_all(dir).expect("cleanup");
    }

    #[test]
    fn rename_entry_rejects_invalid_name_characters() {
        let dir = make_temp_dir();
        let _guard = activate_workspace(&dir);
        let source = dir.join("old.md");
        fs::write(&source, "content").expect("write source");

        let result = rename_entry(
            source.to_string_lossy().to_string(),
            "bad:name.md".to_string(),
            ConflictStrategy::Rename,
        );

        assert!(result.is_err());
        assert!(source.exists());
        fs::remove_dir_all(dir).expect("cleanup");
    }

    #[test]
    fn create_entry_rejects_reserved_windows_names() {
        let dir = make_temp_dir();
        let _guard = activate_workspace(&dir);
        let root = dir.to_string_lossy().to_string();

        let result = create_entry(
            root,
            "CON".to_string(),
            EntryKind::File,
            ConflictStrategy::Fail,
        );

        assert!(result.is_err());
        fs::remove_dir_all(dir).expect("cleanup");
    }

    #[test]
    fn create_extracted_note_writes_content_next_to_source() {
        let dir = make_temp_dir();
        let _guard = activate_workspace(&dir);
        let source = dir.join("source.md");
        fs::write(&source, "source").expect("write source");

        let created = create_extracted_note(
            source.to_string_lossy().to_string(),
            "## Heading\n\nAlpha".to_string(),
        )
        .expect("create extracted note");

        assert_eq!(created.link_target, "Heading");
        let created_path = PathBuf::from(created.path);
        let created_path_string = created_path.to_string_lossy().to_string();
        let canonical_dir = fs::canonicalize(&dir).expect("canonicalize dir");
        assert_eq!(created_path.parent(), Some(canonical_dir.as_path()));
        assert_eq!(
            read_text_file(created_path_string.clone()).expect("read created"),
            "## Heading\n\nAlpha"
        );
        assert!(recent_internal_write_for(&created_path_string).is_some());
        fs::remove_dir_all(dir).expect("cleanup");
    }

    #[test]
    fn create_extracted_note_renames_on_conflict() {
        let dir = make_temp_dir();
        let _guard = activate_workspace(&dir);
        let source = dir.join("source.md");
        fs::write(&source, "source").expect("write source");
        fs::write(dir.join("Alpha.md"), "existing").expect("write existing");

        let created =
            create_extracted_note(source.to_string_lossy().to_string(), "Alpha".to_string())
                .expect("create extracted note");

        assert!(created.path.ends_with("Alpha (1).md"));
        assert_eq!(created.link_target, "Alpha (1)");
        fs::remove_dir_all(dir).expect("cleanup");
    }

    #[test]
    fn create_extracted_note_rejects_non_markdown_sources() {
        let dir = make_temp_dir();
        let _guard = activate_workspace(&dir);
        let source = dir.join("source.txt");
        fs::write(&source, "source").expect("write source");

        let result =
            create_extracted_note(source.to_string_lossy().to_string(), "Alpha".to_string());

        assert!(result.is_err());
        fs::remove_dir_all(dir).expect("cleanup");
    }

    #[test]
    fn copy_entry_works_for_files() {
        let dir = make_temp_dir();
        let _guard = activate_workspace(&dir);
        let source = dir.join("a.md");
        let target_dir = dir.join("sub");
        fs::create_dir_all(&target_dir).expect("create sub");
        fs::write(&source, "content").expect("write source");

        let copied = copy_entry(
            source.to_string_lossy().to_string(),
            target_dir.to_string_lossy().to_string(),
            ConflictStrategy::Fail,
        )
        .expect("copy");

        let text = read_text_file(copied).expect("read copied");
        assert_eq!(text, "content");
        fs::remove_dir_all(dir).expect("cleanup");
    }

    #[test]
    fn read_pdf_data_url_returns_a_browser_safe_data_uri() {
        let dir = make_temp_dir();
        let _guard = activate_workspace(&dir);
        let source = dir.join("report.pdf");
        fs::write(&source, b"%PDF-1.4 test").expect("write pdf");

        let data_url =
            read_pdf_data_url(source.to_string_lossy().to_string()).expect("read pdf data url");

        assert!(data_url.starts_with("data:application/pdf;base64,"));
        assert!(data_url.contains("JVBERi0xLjQgdGVzdA"));
        fs::remove_dir_all(dir).expect("cleanup");
    }

    #[test]
    fn read_pdf_data_url_rejects_path_outside_workspace() {
        let workspace = make_temp_dir();
        let _guard = activate_workspace(&workspace);

        let outside_dir = make_temp_dir();
        let outside = outside_dir.join("outside.pdf");
        fs::write(&outside, b"%PDF-1.4 test").expect("write outside");

        let result = read_pdf_data_url(outside.to_string_lossy().to_string());
        assert!(result.is_err());

        fs::remove_file(outside).expect("cleanup outside file");
        fs::remove_dir_all(outside_dir).expect("cleanup outside dir");
        fs::remove_dir_all(workspace).expect("cleanup workspace");
    }

    #[test]
    fn children_mark_protected_markdown_pages() {
        let root =
            std::env::temp_dir().join(format!("tomosona-tree-protection-{}", std::process::id()));
        std::fs::create_dir_all(&root).unwrap();
        std::fs::write(root.join("plain.md"), "plain").unwrap();
        std::fs::write(
            root.join("protected.md"),
            "-----BEGIN TOMOSONA ENCRYPTED PAGE-----\npayload\n",
        )
        .unwrap();
        let nodes = crate::fs_list::collect_children(&root, &root, None).unwrap();
        assert!(
            !nodes
                .iter()
                .find(|node| node.name == "plain.md")
                .unwrap()
                .is_protected
        );
        assert!(
            nodes
                .iter()
                .find(|node| node.name == "protected.md")
                .unwrap()
                .is_protected
        );
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn open_path_external_rejects_path_outside_workspace() {
        let workspace = make_temp_dir();
        let _guard = activate_workspace(&workspace);

        let outside_dir = make_temp_dir();
        let outside = outside_dir.join("outside.md");
        fs::write(&outside, "x").expect("write outside");

        let result = open_path_external(outside.to_string_lossy().to_string());
        assert!(result.is_err());

        fs::remove_file(outside).expect("cleanup outside file");
        fs::remove_dir_all(outside_dir).expect("cleanup outside dir");
        fs::remove_dir_all(workspace).expect("cleanup workspace");
    }

    #[test]
    fn reveal_in_file_manager_rejects_path_outside_workspace() {
        let workspace = make_temp_dir();
        let _guard = activate_workspace(&workspace);

        let outside_dir = make_temp_dir();
        let outside = outside_dir.join("outside.md");
        fs::write(&outside, "x").expect("write outside");

        let result = reveal_in_file_manager(outside.to_string_lossy().to_string());
        assert!(result.is_err());

        fs::remove_file(outside).expect("cleanup outside file");
        fs::remove_dir_all(outside_dir).expect("cleanup outside dir");
        fs::remove_dir_all(workspace).expect("cleanup workspace");
    }

    #[test]
    fn sanitize_external_url_allows_expected_schemes() {
        assert_eq!(
            sanitize_external_url("https://example.com/path").expect("https url"),
            "https://example.com/path"
        );
        assert_eq!(
            sanitize_external_url("http://example.com").expect("http url"),
            "http://example.com"
        );
        assert_eq!(
            sanitize_external_url("mailto:test@example.com").expect("mailto url"),
            "mailto:test@example.com"
        );
    }

    #[test]
    fn sanitize_external_url_rejects_invalid_schemes() {
        assert!(sanitize_external_url("javascript:alert(1)").is_err());
        assert!(sanitize_external_url("file:///tmp/foo").is_err());
        assert!(sanitize_external_url("www.example.com").is_err());
    }

    #[test]
    fn sanitize_external_url_rejects_missing_host_and_payload() {
        assert!(sanitize_external_url("https://").is_err());
        assert!(sanitize_external_url("http:///path").is_err());
        assert!(sanitize_external_url("mailto:").is_err());
    }

    #[test]
    fn open_external_url_rejects_invalid_scheme() {
        let result = open_external_url("javascript:alert(1)".to_string());
        assert!(result.is_err());
    }
}
