//! File preview rendering: images, spreadsheets, and pandoc-based documents.
//!
//! Extracted from fs_ops.rs to keep that module focused on filesystem mutations.

use base64::{engine::general_purpose::STANDARD, Engine};
use calamine::{open_workbook_auto, Data, DataType, Reader};
use std::{
    env, fs,
    io::Read,
    path::{Path, PathBuf},
    process::Command,
    time::{SystemTime, UNIX_EPOCH},
};
use zip::{ZipArchive, ZipWriter, write::SimpleFileOptions};

use crate::fs_ops::{ensure_within_root, normalize_existing_path};
use crate::{active_workspace_root, AppError, Result};

fn image_mime_type_for_path(path: &Path) -> Option<&'static str> {
    let ext = path.extension()?.to_str()?.to_ascii_lowercase();
    match ext.as_str() {
        "png" => Some("image/png"),
        "jpg" | "jpeg" => Some("image/jpeg"),
        "gif" => Some("image/gif"),
        "webp" => Some("image/webp"),
        "svg" | "svgz" => Some("image/svg+xml"),
        "bmp" => Some("image/bmp"),
        "ico" => Some("image/x-icon"),
        _ => None,
    }
}

pub(crate) fn binary_file_extension_for_path(path: &Path) -> bool {
    let Some(ext) = path.extension().and_then(|value| value.to_str()) else {
        return false;
    };
    matches!(
        ext.to_ascii_lowercase().as_str(),
        "png"
            | "jpg"
            | "jpeg"
            | "gif"
            | "webp"
            | "bmp"
            | "ico"
            | "tif"
            | "tiff"
            | "avif"
            | "heic"
            | "heif"
            | "svgz"
            | "pdf"
            | "doc"
            | "docx"
            | "xls"
            | "xlsx"
            | "ppt"
            | "pptx"
            | "odt"
            | "ods"
            | "odp"
            | "epub"
            | "zip"
            | "tar"
            | "gz"
            | "bz2"
            | "xz"
            | "7z"
            | "rar"
            | "jar"
            | "apk"
            | "exe"
            | "dll"
            | "so"
            | "dylib"
            | "bin"
            | "iso"
            | "woff"
            | "woff2"
            | "ttf"
            | "otf"
            | "eot"
            | "mp3"
            | "wav"
            | "flac"
            | "aac"
            | "ogg"
            | "m4a"
            | "mp4"
            | "mkv"
            | "mov"
            | "avi"
            | "webm"
    )
}

pub(crate) fn looks_like_text(bytes: &[u8]) -> bool {
    if bytes.is_empty() {
        return true;
    }
    if bytes.contains(&0) {
        return false;
    }
    std::str::from_utf8(bytes).is_ok()
}

#[tauri::command]
pub fn read_image_data_url(path: String) -> Result<String> {
    let root = active_workspace_root()?;
    let pb = normalize_existing_path(&path)?;
    ensure_within_root(&root, &pb)?;
    let mime = image_mime_type_for_path(&pb).ok_or(AppError::InvalidOperation(
        "Unsupported image format.".to_string(),
    ))?;
    let bytes = fs::read(&pb)?;
    let encoded = STANDARD.encode(bytes);
    Ok(format!("data:{mime};base64,{encoded}"))
}

fn spreadsheet_input_format_for_path(path: &Path) -> Option<&'static str> {
    let ext = path.extension()?.to_str()?.to_ascii_lowercase();
    match ext.as_str() {
        "xlsx" => Some("xlsx"),
        "ods" => Some("ods"),
        _ => None,
    }
}

fn escape_html(value: &str) -> String {
    let mut escaped = String::with_capacity(value.len());
    for ch in value.chars() {
        match ch {
            '&' => escaped.push_str("&amp;"),
            '<' => escaped.push_str("&lt;"),
            '>' => escaped.push_str("&gt;"),
            '"' => escaped.push_str("&quot;"),
            '\'' => escaped.push_str("&#39;"),
            _ => escaped.push(ch),
        }
    }
    escaped
}

pub(crate) fn spreadsheet_column_label(mut column_index: usize) -> String {
    let mut label = String::new();
    loop {
        let remainder = column_index % 26;
        label.push((b'A' + remainder as u8) as char);
        if column_index < 26 {
            break;
        }
        column_index = (column_index / 26) - 1;
    }
    label.chars().rev().collect()
}

fn spreadsheet_cell_text(cell: Option<&Data>) -> String {
    cell.and_then(|value| value.as_string()).unwrap_or_default()
}

pub(crate) fn render_spreadsheet_sheet_html(
    sheet_index: usize,
    sheet_name: &str,
    range: &calamine::Range<Data>,
) -> String {
    let (row_start, col_start) = range.start().unwrap_or((0, 0));
    let (row_count, col_count) = range.get_size();
    let used_cells = range.used_cells().count();
    let sheet_id = format!("sheet-{sheet_index}");
    let sheet_title = escape_html(sheet_name);
    let mut html = String::new();

    html.push_str(&format!(
        "<section class=\"spreadsheet-sheet\" data-spreadsheet-sheet data-sheet-id=\"{sheet_id}\" data-active=\"{}\"{}>",
        if sheet_index == 0 { "true" } else { "false" },
        if sheet_index == 0 { "" } else { " hidden" }
    ));
    html.push_str(&format!(
        "<header class=\"spreadsheet-sheet-head\"><div><h2>{sheet_title}</h2><p>{row_count} rows · {col_count} columns · {used_cells} filled cells</p></div><span class=\"spreadsheet-sheet-range\">R{}C{}</span></header>",
        row_start + 1,
        col_start + 1
    ));

    if row_count == 0 || col_count == 0 {
        html.push_str("<div class=\"spreadsheet-empty\">This sheet is empty.</div></section>");
        return html;
    }

    html.push_str("<div class=\"spreadsheet-table-shell\"><table class=\"spreadsheet-table\">");
    html.push_str("<thead><tr><th class=\"spreadsheet-corner\"></th>");
    for col_offset in 0..col_count {
        let label = spreadsheet_column_label((col_start as usize) + col_offset);
        html.push_str(&format!("<th scope=\"col\">{}</th>", escape_html(&label)));
    }
    html.push_str("</tr></thead><tbody>");

    for row_offset in 0..row_count {
        let row_number = row_start as usize + row_offset + 1;
        html.push_str("<tr>");
        html.push_str(&format!(
            "<th scope=\"row\" class=\"spreadsheet-row-header\">{row_number}</th>"
        ));

        for col_offset in 0..col_count {
            let value = spreadsheet_cell_text(
                range.get_value((row_start + row_offset as u32, col_start + col_offset as u32)),
            );
            html.push_str(&format!("<td>{}</td>", escape_html(&value)));
        }

        html.push_str("</tr>");
    }

    html.push_str("</tbody></table></div></section>");
    html
}

pub(crate) fn decorate_spreadsheet_preview_html(html: String, title: &str) -> String {
    let injection = format!(
        r#"{}<style>
html {{
  background: var(--app-bg, var(--surface-bg, #f4f7fb));
}}
body {{
  margin: 0;
  background: var(--app-bg, var(--surface-bg, #f4f7fb));
  color: var(--text-main, #1a1a18);
  font-family: var(--font-editor, var(--font-sans, ui-sans-serif, system-ui, sans-serif));
  line-height: 1.45;
  -webkit-font-variant-ligatures: none;
  font-variant-ligatures: none;
  font-feature-settings: "liga" 0;
}}
.spreadsheet-preview-shell {{
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}}
.spreadsheet-preview {{
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
  padding: 0.9rem 0.9rem 1.1rem;
  box-sizing: border-box;
}}
.spreadsheet-tab-input {{
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  border: 0;
  opacity: 0;
  pointer-events: none;
  overflow: hidden;
  clip-path: inset(50%);
}}
.spreadsheet-preview-head {{
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 0.5rem;
}}
.spreadsheet-preview-head h1 {{
  margin: 0;
  font-size: 0.98rem;
  font-weight: 650;
  letter-spacing: -0.01em;
}}
.spreadsheet-preview-head p {{
  margin: 0.18rem 0 0;
  font-size: 0.8rem;
  color: var(--text-soft, #5c5c56);
}}
.spreadsheet-preview-tabs {{
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
  padding: 0.2rem;
  border-radius: 999px;
  background: color-mix(in srgb, var(--surface-subtle, #edf2f8) 72%, transparent);
  border: 1px solid var(--border-subtle, #d5dde8);
  position: sticky;
  top: 0;
  z-index: 2;
  backdrop-filter: blur(8px);
}}
.spreadsheet-tab-btn {{
  display: inline-flex;
  align-items: center;
  border: 1px solid transparent;
  background: transparent;
  color: var(--text-soft, #5c5c56);
  border-radius: 999px;
  padding: 0.3rem 0.62rem;
  font: inherit;
  font-size: 0.8rem;
  font-weight: 600;
  line-height: 1.1;
  cursor: pointer;
  transition: background-color 120ms ease, color 120ms ease, border-color 120ms ease;
}}
.spreadsheet-tab-btn:hover {{
  background: color-mix(in srgb, var(--surface-bg, #ffffff) 72%, transparent);
  color: var(--text-main, #1a1a18);
}}
.spreadsheet-tab-btn[data-active="true"] {{
  background: var(--surface-bg, #ffffff);
  color: var(--text-main, #1a1a18);
  border-color: var(--border-subtle, #d5dde8);
  box-shadow: 0 1px 0 color-mix(in srgb, var(--border-subtle, #d5dde8) 45%, transparent);
}}
.spreadsheet-tab-btn:focus-visible {{
  outline: 2px solid var(--accent, #1f5f9b);
  outline-offset: 2px;
}}
.spreadsheet-sheet {{
  flex: 1;
  min-height: 0;
  flex-direction: column;
  gap: 0.55rem;
  scroll-margin-top: 5rem;
}}
.spreadsheet-sheet[hidden] {{
  display: none;
}}
.spreadsheet-sheet[data-active="true"] {{
  display: flex;
}}
.spreadsheet-sheet-head {{
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 1rem;
}}
.spreadsheet-sheet-head h2 {{
  margin: 0;
  font-size: 0.92rem;
  font-weight: 650;
}}
.spreadsheet-sheet-head p,
.spreadsheet-sheet-range {{
  margin: 0;
  font-size: 0.76rem;
  color: var(--text-soft, #5c5c56);
}}
.spreadsheet-table-shell {{
  flex: 1;
  min-height: 0;
  overflow: auto;
  border: 1px solid var(--border-subtle, #d5dde8);
  border-radius: 0.8rem;
  background: var(--surface-bg, #ffffff);
  box-shadow: 0 1px 0 color-mix(in srgb, var(--border-subtle, #d5dde8) 38%, transparent);
}}
.spreadsheet-table {{
  width: max(100%, max-content);
  min-width: 100%;
  border-collapse: separate;
  border-spacing: 0;
  table-layout: fixed;
  font-size: 0.76rem;
}}
.spreadsheet-table thead th,
.spreadsheet-table tbody th,
.spreadsheet-table td {{
  border-right: 1px solid var(--border-subtle, #d5dde8);
  border-bottom: 1px solid var(--border-subtle, #d5dde8);
  padding: 0.28rem 0.4rem;
  min-width: 4.5rem;
  max-width: 18rem;
  vertical-align: top;
  white-space: pre-wrap;
  word-break: break-word;
}}
.spreadsheet-table thead th {{
  position: sticky;
  top: 0;
  z-index: 1;
  background: color-mix(in srgb, var(--surface-muted, #edf2f8) 78%, var(--surface-bg, #ffffff));
  font-weight: 650;
  text-align: center;
  color: var(--text-main, #1a1a18);
}}
.spreadsheet-table tbody th {{
  position: sticky;
  left: 0;
  z-index: 1;
  background: color-mix(in srgb, var(--surface-muted, #edf2f8) 78%, var(--surface-bg, #ffffff));
  font-weight: 650;
  text-align: right;
  color: var(--text-main, #1a1a18);
  min-width: 2.85rem;
  width: 2.85rem;
}}
.spreadsheet-table .spreadsheet-corner {{
  left: 0;
  z-index: 2;
  min-width: 2.85rem;
  width: 2.85rem;
}}
.spreadsheet-table td {{
  background: var(--surface-bg, #ffffff);
}}
.spreadsheet-table tr:last-child > th,
.spreadsheet-table tr:last-child > td {{
  border-bottom: none;
}}
.spreadsheet-table tr > th:last-child,
.spreadsheet-table tr > td:last-child {{
  border-right: none;
}}
.spreadsheet-empty {{
  padding: 1rem 1.1rem;
  border: 1px dashed var(--border-subtle, #d5dde8);
  border-radius: 0.75rem;
  color: var(--text-soft, #5c5c56);
  background: color-mix(in srgb, var(--surface-subtle, #edf2f8) 40%, transparent);
}}
@media (max-width: 840px) {{
  .spreadsheet-preview {{
    padding: 0.75rem;
  }}

  .spreadsheet-sheet-head {{
    flex-direction: column;
    align-items: flex-start;
  }}
}}
</style>
<title>{}</title>"#,
        preview_srcdoc_csp_meta(),
        title
    );

    if let Some(head_end) = html.find("</head>") {
        let mut decorated = String::with_capacity(html.len() + injection.len());
        decorated.push_str(&html[..head_end]);
        decorated.push_str(&injection);
        decorated.push_str(&html[head_end..]);
        return decorated;
    }

    format!("{injection}{html}")
}

fn build_spreadsheet_preview_script(sheet_count: usize) -> String {
    let mut script = String::from(
        r#"<script>
(function () {
  function setActive(root, sheetId) {
    var tabs = Array.from(root.querySelectorAll('[data-spreadsheet-tab]'));
    var sheets = Array.from(root.querySelectorAll('[data-spreadsheet-sheet]'));

    tabs.forEach(function (tab) {
      var isActive = tab.dataset.sheetId === sheetId;
      tab.dataset.active = isActive ? 'true' : 'false';
      tab.setAttribute('aria-current', isActive ? 'true' : 'false');
    });

    sheets.forEach(function (sheet) {
      var isActive = sheet.dataset.sheetId === sheetId;
      sheet.dataset.active = isActive ? 'true' : 'false';
      sheet.hidden = !isActive;
    });
  }

  var root = document.querySelector('[data-spreadsheet-preview]');
  if (!root) return;

  root.addEventListener('click', function (event) {
    var tab = event.target.closest('[data-spreadsheet-tab]');
    if (!tab || !root.contains(tab)) return;
    event.preventDefault();
    setActive(root, tab.dataset.sheetId);
  });

  var initial = root.querySelector('[data-spreadsheet-tab][data-active="true"]') || root.querySelector('[data-spreadsheet-tab]');
  if (initial) {
    setActive(root, initial.dataset.sheetId);
  }
})();
</script>"#,
    );
    if sheet_count == 0 {
        script.clear();
    }
    script
}

fn render_spreadsheet_preview_html_sync(path: String) -> Result<String> {
    let root = active_workspace_root()?;
    let pb = normalize_existing_path(&path)?;
    ensure_within_root(&root, &pb)?;
    spreadsheet_input_format_for_path(&pb).ok_or_else(|| {
        AppError::InvalidOperation("Preview unavailable for this file format.".to_string())
    })?;

    let mut workbook = open_workbook_auto(&pb)
        .map_err(|err| AppError::InvalidOperation(format!("Spreadsheet preview failed: {err}")))?;

    let sheet_names = workbook.sheet_names().to_owned();
    if sheet_names.is_empty() {
        return Err(AppError::InvalidOperation(
            "Spreadsheet preview failed: no sheets were found.".to_string(),
        ));
    }

    let mut html = String::new();
    html.push_str("<!DOCTYPE html><html><head><meta charset=\"utf-8\"></head><body>");
    html.push_str(
        "<div class=\"spreadsheet-preview-shell\"><main class=\"spreadsheet-preview\" data-spreadsheet-preview>",
    );
    html.push_str(&format!(
        "<header class=\"spreadsheet-preview-head\"><div><h1>{}</h1><p>{} sheet{}</p></div></header>",
        escape_html(
            pb.file_name()
                .and_then(|name| name.to_str())
                .unwrap_or("Spreadsheet preview")
        ),
        sheet_names.len(),
        if sheet_names.len() == 1 { "" } else { "s" }
    ));
    html.push_str("<nav class=\"spreadsheet-preview-tabs\" aria-label=\"Spreadsheet sheets\">");

    let mut rendered_sheets = Vec::new();
    for (index, sheet_name) in sheet_names.iter().enumerate() {
        let sheet_label = escape_html(sheet_name);
        html.push_str(&format!(
            "<button type=\"button\" class=\"spreadsheet-tab-btn\" data-spreadsheet-tab data-sheet-id=\"sheet-{index}\"{}>{sheet_label}</button>",
            if index == 0 { " data-active=\"true\" aria-current=\"true\"" } else { "" }
        ));

        match workbook.worksheet_range(sheet_name) {
            Ok(range) => rendered_sheets.push(render_spreadsheet_sheet_html(index, sheet_name, &range)),
            Err(err) => rendered_sheets.push(format!(
                "<section class=\"spreadsheet-sheet\" data-spreadsheet-sheet data-sheet-id=\"sheet-{index}\" data-active=\"{}\"{}><div class=\"spreadsheet-empty\">Could not load this sheet: {}</div></section>",
                if index == 0 { "true" } else { "false" },
                if index == 0 { "" } else { " hidden" },
                escape_html(&err.to_string())
            )),
        }
    }

    html.push_str("</nav>");
    html.push_str("<div class=\"spreadsheet-sheets\">");
    for sheet_html in rendered_sheets {
        html.push_str(&sheet_html);
    }
    html.push_str("</div></main></div>");
    html.push_str(&build_spreadsheet_preview_script(sheet_names.len()));
    html.push_str("</body></html>");
    let decorated = decorate_spreadsheet_preview_html(html, "Spreadsheet preview");
    Ok(decorated)
}

#[tauri::command]
pub async fn render_spreadsheet_preview_html(path: String) -> Result<String> {
    tauri::async_runtime::spawn_blocking(move || render_spreadsheet_preview_html_sync(path))
        .await
        .map_err(|_| AppError::OperationFailed)?
}

pub(crate) fn pandoc_input_format_for_path(path: &Path) -> Option<&'static str> {
    let ext = path.extension()?.to_str()?.to_ascii_lowercase();
    match ext.as_str() {
        "docx" => Some("docx"),
        "odt" => Some("odt"),
        "csv" => Some("csv"),
        "tsv" => Some("tsv"),
        "html" | "htm" => Some("html"),
        "rst" => Some("rst"),
        "tex" | "latex" => Some("latex"),
        "epub" => Some("epub"),
        "org" => Some("org"),
        "asciidoc" | "adoc" => Some("asciidoc"),
        _ => None,
    }
}

pub(crate) fn unwrap_pandoc_list_blockquotes(html: String) -> String {
    html.replace("<li><blockquote><p>", "<li><p>")
        .replace("</p></blockquote></li>", "</p></li>")
}

pub(crate) fn preview_srcdoc_csp_meta() -> &'static str {
    r#"<meta http-equiv="Content-Security-Policy" content="default-src 'none'; base-uri 'none'; form-action 'none'; object-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; font-src 'self' data:; media-src data:">"#
}

fn find_ascii_case_insensitive(haystack: &str, needle: &str) -> Option<usize> {
    let haystack = haystack.as_bytes();
    let needle = needle.as_bytes();
    if needle.is_empty() || needle.len() > haystack.len() {
        return None;
    }

    haystack
        .windows(needle.len())
        .position(|window| window.eq_ignore_ascii_case(needle))
}

fn find_tag_open_end(html: &str, tag_start: usize) -> Option<usize> {
    let bytes = html.as_bytes();
    let mut index = tag_start;
    let mut quote: Option<u8> = None;

    while index < bytes.len() {
        let current = bytes[index];
        match quote {
            Some(active_quote) if current == active_quote => quote = None,
            Some(_) => {}
            None if current == b'"' || current == b'\'' => quote = Some(current),
            None if current == b'>' => return Some(index + 1),
            None => {}
        }
        index += 1;
    }

    None
}

fn find_open_tag_bounds(html: &str, tag: &str) -> Option<(usize, usize)> {
    let open_tag = format!("<{tag}");
    let start = find_ascii_case_insensitive(html, &open_tag)?;
    let boundary = html.as_bytes().get(start + 1 + tag.len()).copied();
    if !matches!(
        boundary,
        Some(b'>') | Some(b'/') | Some(b' ') | Some(b'\t') | Some(b'\n') | Some(b'\r')
    ) {
        return None;
    }

    let end = find_tag_open_end(html, start)?;
    Some((start, end))
}

fn find_closing_tag_start(html: &str, tag: &str) -> Option<usize> {
    let close_tag = format!("</{tag}>");
    find_ascii_case_insensitive(html, &close_tag)
}

fn inject_into_head(html: &str, injection: &str) -> Option<String> {
    let (_, head_end) = find_open_tag_bounds(html, "head")?;
    let mut decorated = String::with_capacity(html.len() + injection.len());
    decorated.push_str(&html[..head_end]);
    decorated.push_str(injection);
    decorated.push_str(&html[head_end..]);
    Some(decorated)
}

/// Private-use sentinel injected into docx XML at each page break so the
/// pandoc HTML output can be split back into pages. Pandoc itself flattens
/// `<w:br w:type="page"/>` into a plain `<br />`, indistinguishable from a
/// soft line break, so the breaks must be marked before conversion.
pub(crate) const PAGE_BREAK_SENTINEL: char = '\u{E000}';

/// Returns the bounds of the next `<w:br .../>` or `<w:lastRenderedPageBreak/>`
/// tag in `remainder`, if any.
fn find_next_break_tag(remainder: &str) -> Option<(usize, usize)> {
    let br = remainder.find("<w:br");
    let rendered = remainder.find("<w:lastRenderedPageBreak");
    let start = match (br, rendered) {
        (Some(a), Some(b)) => a.min(b),
        (Some(a), None) => a,
        (None, Some(b)) => b,
        (None, None) => return None,
    };
    let tag_end = remainder[start..].find("/>")? + start + 2;
    Some((start, tag_end))
}

/// True for explicit page breaks (`<w:br w:type="page"/>`) and Word's
/// rendered page-break hints; plain `<w:br/>` is a soft line break.
fn is_page_break_tag(tag: &str) -> bool {
    if tag.starts_with("<w:lastRenderedPageBreak") {
        return true;
    }
    tag.starts_with("<w:br") && (tag.contains("w:type=\"page\"") || tag.contains("w:type='page'"))
}

/// Replaces every page-break tag in `document.xml` with a standalone sentinel
/// paragraph. The surrounding run/paragraph are closed and reopened so the
/// XML stays valid. Returns the transformed XML and the number of breaks.
pub(crate) fn inject_page_break_sentinels(xml: &str) -> (String, usize) {
    let sentinel_para = format!(
        "</w:r></w:p><w:p><w:r><w:t xml:space=\"preserve\">{PAGE_BREAK_SENTINEL}</w:t></w:r></w:p><w:p><w:r>"
    );
    let mut output = String::with_capacity(xml.len() + 64);
    let mut remainder = xml;
    let mut count = 0usize;

    while let Some((start, end)) = find_next_break_tag(remainder) {
        let tag = &remainder[start..end];
        output.push_str(&remainder[..start]);
        if is_page_break_tag(tag) {
            output.push_str(&sentinel_para);
            count += 1;
        } else {
            output.push_str(tag);
        }
        remainder = &remainder[end..];
    }

    output.push_str(remainder);
    (output, count)
}

/// Splits body inner HTML on sentinel paragraphs (`<p>\u{E000}</p>`) emitted
/// from docx page breaks. Any leftover inline sentinel char is stripped.
fn split_body_on_page_breaks(inner: &str) -> Vec<String> {
    let marker = format!("<p>{PAGE_BREAK_SENTINEL}</p>");
    let chunks: Vec<String> = inner
        .split(&marker)
        .map(|chunk| chunk.replace(PAGE_BREAK_SENTINEL, ""))
        .filter(|chunk| !chunk.trim().is_empty())
        .collect();

    if chunks.is_empty() {
        vec![inner.replace(PAGE_BREAK_SENTINEL, "")]
    } else {
        chunks
    }
}

/// Reads a `name="value"` attribute from an XML tag as u32.
fn xml_attr_u32(tag: &str, name: &str) -> Option<u32> {
    let needle = format!("{name}=\"");
    let start = tag.find(&needle)? + needle.len();
    let end = tag[start..].find('"')? + start;
    tag[start..end].parse().ok()
}

/// Extracts the page size in CSS px (96dpi) from `<w:pgSz w:w=".." w:h=".."/>`
/// tags. The last one wins: it belongs to the body-level `<w:sectPr>`.
/// 1 twip = 1/1440 inch, so px = twips / 15.
pub(crate) fn parse_pg_sz_px(xml: &str) -> Option<(u32, u32)> {
    let mut result = None;
    let mut rest = xml;
    while let Some(pos) = rest.find("<w:pgSz") {
        let after = &rest[pos..];
        let Some(gt) = after.find('>') else { break };
        let tag = &after[..gt];
        if let (Some(w), Some(h)) = (xml_attr_u32(tag, "w:w"), xml_attr_u32(tag, "w:h")) {
            result = Some((w / 15, h / 15));
        }
        rest = &after[gt..];
    }
    result
}

/// Page size (width, height) in CSS px of a docx, from its document.xml.
pub(crate) fn docx_page_size_px(path: &Path) -> Result<Option<(u32, u32)>> {
    let file = fs::File::open(path)?;
    let mut archive = ZipArchive::new(file)
        .map_err(|err| AppError::InvalidOperation(format!("Could not read DOCX archive: {err}")))?;
    let mut xml = String::new();
    archive
        .by_name("word/document.xml")
        .map_err(|err| AppError::InvalidOperation(format!("Could not read word/document.xml: {err}")))?
        .read_to_string(&mut xml)
        .map_err(|_| AppError::OperationFailed)?;
    Ok(parse_pg_sz_px(&xml))
}

fn wrap_body_contents(html: &str, page_size: Option<(u32, u32)>) -> Option<String> {
    let (_, body_end) = find_open_tag_bounds(html, "body")?;
    let body_close = find_closing_tag_start(html, "body")?;

    if body_close <= body_end {
        return None;
    }

    let page_attrs = match page_size {
        Some((w, h)) => format!(" data-page-w=\"{w}\" data-page-h=\"{h}\""),
        None => String::new(),
    };
    let mut wrapped = String::with_capacity(html.len() + 128);
    wrapped.push_str(&html[..body_end]);
    wrapped.push_str("<div class=\"pandoc-preview-shell\"");
    wrapped.push_str(&page_attrs);
    wrapped.push_str(">");
    for chunk in split_body_on_page_breaks(&html[body_end..body_close]) {
        wrapped.push_str("<article class=\"pandoc-preview\">");
        wrapped.push_str(&chunk);
        wrapped.push_str("</article>");
    }
    wrapped.push_str("</div>");
    wrapped.push_str(&html[body_close..]);

    Some(wrapped)
}

pub(crate) fn decorate_pandoc_html(html: String, title: &str, page_size: Option<(u32, u32)>) -> String {
    let injection = format!(
        r#"{}<style>
html {{
  background: #e8ebf1;
  scrollbar-gutter: stable both-edges;
}}
/* html body (not plain body) so these beat pandoc's own template styles,
   which set body {{ max-width: 36em; padding: 50px; margin: 0 auto; }}. */
html body {{
  margin: 0;
  padding: 0;
  max-width: none;
  background: #e8ebf1;
  color: #1a1a18;
  font-family: Calibri, Carlito, Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  line-height: 1.4;
  -webkit-hyphens: none;
  hyphens: none;
  -webkit-font-variant-ligatures: none;
  font-variant-ligatures: none;
  font-feature-settings: "liga" 0;
}}
.pandoc-preview-shell {{
  margin: 0;
  padding: 0.5rem 1.25rem 2rem;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1.5rem;
}}
.pandoc-preview {{
  width: 800px;
  margin: 0 auto;
  box-sizing: border-box;
  padding: 3rem 4rem;
  min-height: calc(100vh - 2.5rem);
  background: #ffffff;
  color: #1a1a18;
  border-radius: 3px;
  box-shadow: 0 1px 2px rgba(16, 24, 40, 0.08), 0 14px 36px rgba(16, 24, 40, 0.16);
  --pandoc-scale: 1;
  outline: none;
  word-wrap: break-word;
  overflow-wrap: break-word;
  font-size: calc(1rem * var(--pandoc-scale, 1));
  line-height: 1.4;
}}
.pandoc-preview > * {{
  position: relative;
}}
.pandoc-preview p {{
  font-size: calc(1rem * var(--pandoc-scale, 1));
  margin: 0.42rem 0;
}}
.pandoc-preview strong,
.pandoc-preview b {{
  font-weight: 600;
}}
.pandoc-preview h1 {{
  font-size: calc(1.9rem * var(--pandoc-scale, 1));
  font-weight: 580;
  line-height: 1.35;
  margin: 0.68rem 0 0.45rem;
  color: #1a1a18;
}}
.pandoc-preview h2 {{
  font-size: calc(1.6rem * var(--pandoc-scale, 1));
  line-height: 1.35;
  margin: 0.95rem 0 0.8rem;
  color: #1a1a18;
}}
.pandoc-preview h3 {{
  font-size: calc(1.35rem * var(--pandoc-scale, 1));
  line-height: 1.35;
  margin: 0.75rem 0 0.45rem;
  color: #1a1a18;
}}
.pandoc-preview h4 {{
  font-size: calc(1.18rem * var(--pandoc-scale, 1));
  font-weight: 560;
  line-height: 1.35;
  margin: 0.62rem 0 0.35rem;
  color: #1a1a18;
}}
.pandoc-preview h5 {{
  font-size: calc(1.04rem * var(--pandoc-scale, 1));
  font-weight: 540;
  line-height: 1.35;
  margin: 0.5rem 0 0.28rem;
  color: #44576b;
}}
.pandoc-preview h6 {{
  font-size: calc(0.94rem * var(--pandoc-scale, 1));
  font-weight: 520;
  line-height: 1.35;
  margin: 0.45rem 0 0.22rem;
  color: #66788b;
}}
.pandoc-preview :not(pre) > code {{
  border-radius: 0.34rem;
  padding: 0.06rem 0.38rem;
  font-size: 0.92em;
  font-family: "SFMono-Regular", ui-monospace, "Cascadia Code", "Source Code Pro", Menlo, Consolas, monospace;
  background: #edf2f8;
}}
.pandoc-preview ul,
.pandoc-preview ol {{
  margin: 0.32rem 0 0.45rem 1.35rem;
  padding: 0;
}}
.pandoc-preview li {{
  margin: 0.2rem 0;
}}
.pandoc-preview table {{
  width: 100%;
  max-width: 100%;
  border-collapse: separate;
  border-spacing: 0;
  margin: 0.36rem 0;
  border: 1px solid #d5dde8;
  border-radius: 0.52rem;
  overflow: hidden;
  background: #ffffff;
  font-size: calc(0.82rem * var(--pandoc-scale, 1));
  line-height: 1.3;
  table-layout: fixed;
}}
.pandoc-preview th,
.pandoc-preview td {{
  border-right: 1px solid #d5dde8;
  border-bottom: 1px solid #d5dde8;
  padding: 0.24rem 0.34rem;
  vertical-align: top;
  text-align: left;
  min-width: 2.6rem;
}}
.pandoc-preview tr:last-child > th,
.pandoc-preview tr:last-child > td {{
  border-bottom: none;
}}
.pandoc-preview tr > th:last-child,
.pandoc-preview tr > td:last-child {{
  border-right: none;
}}
.pandoc-preview th {{
  font-weight: 640;
  background: #edf2f8;
  color: #16202d;
}}
.pandoc-preview pre {{
  border: 1px solid #d5dde8;
  border-radius: 0.6rem;
  padding: 0.8rem;
  overflow: auto;
  background: #ffffff;
}}
.pandoc-preview blockquote {{
  margin-inline: 0;
  padding-inline-start: 0;
  border-inline-start: 0;
}}
.pandoc-preview img,
.pandoc-preview video,
.pandoc-preview svg,
.pandoc-preview canvas {{
  max-width: 100%;
}}
.pandoc-preview a {{
  color: #1f5f9b;
}}
@media (max-width: 840px) {{
.pandoc-preview-shell {{
  padding: 0.5rem 0.5rem 1.5rem;
  gap: 1rem;
}}
.pandoc-preview {{
  width: 100%;
  min-height: calc(100vh - 2rem);
  padding: 1.5rem 1.25rem;
}}
}}
@media (prefers-color-scheme: dark) {{
html {{
  background: #14171d;
}}
html body {{
  background: #14171d;
}}
.pandoc-preview {{
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.45), 0 14px 36px rgba(0, 0, 0, 0.55);
}}
}}
</style>
<meta name="color-scheme" content="light dark">
<title>{}</title>"#,
        preview_srcdoc_csp_meta(),
        title
    );

    let decorated = if let Some(decorated) = inject_into_head(&html, &injection) {
        decorated
    } else {
        format!("{injection}{html}")
    };

    wrap_body_contents(&decorated, page_size).unwrap_or(decorated)
}

fn decorate_pandoc_preview_html(html: String, title: &str, page_size: Option<(u32, u32)>) -> String {
    decorate_pandoc_html(html, title, page_size)
}

fn pandoc_binary_candidates() -> Vec<PathBuf> {
    let mut candidates = vec![
        PathBuf::from("/opt/homebrew/bin/pandoc"),
        PathBuf::from("/usr/local/bin/pandoc"),
        PathBuf::from("/usr/bin/pandoc"),
    ];

    if let Some(path) = env::var_os("PATH") {
        for dir in env::split_paths(&path) {
            candidates.push(dir.join("pandoc"));
        }
    }

    candidates
}

pub(crate) fn resolve_pandoc_binary() -> Option<PathBuf> {
    pandoc_binary_candidates()
        .into_iter()
        .find(|candidate| candidate.is_file())
}

/// Removes the temporary docx copy when dropped.
pub(crate) struct TempDocxGuard(PathBuf);

impl Drop for TempDocxGuard {
    fn drop(&mut self) {
        let _ = fs::remove_file(&self.0);
    }
}

/// When the docx contains page breaks, writes a temporary copy of it with a
/// sentinel paragraph injected at each break and returns its path. The
/// original file is never modified. Returns `None` when there are no breaks.
pub(crate) fn docx_with_page_break_sentinels(path: &Path) -> Result<Option<(PathBuf, TempDocxGuard)>> {
    use std::io::Write as _;

    let file = fs::File::open(path)?;
    let mut archive = ZipArchive::new(file)
        .map_err(|err| AppError::InvalidOperation(format!("Could not read DOCX archive: {err}")))?;

    let mut document_xml = String::new();
    {
        let mut entry = archive.by_name("word/document.xml").map_err(|err| {
            AppError::InvalidOperation(format!("Could not read word/document.xml: {err}"))
        })?;
        entry
            .read_to_string(&mut document_xml)
            .map_err(|_| AppError::OperationFailed)?;
    }

    let (transformed, break_count) = inject_page_break_sentinels(&document_xml);
    if break_count == 0 {
        return Ok(None);
    }

    let nonce = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_nanos())
        .unwrap_or(0);
    let temp_path = env::temp_dir().join(format!(
        "tomosona-pagebreak-{}-{nonce}.docx",
        std::process::id()
    ));
    let temp_file = fs::File::create(&temp_path)?;
    let mut writer = ZipWriter::new(temp_file);

    for index in 0..archive.len() {
        let mut entry = archive.by_index(index).map_err(|err| {
            AppError::InvalidOperation(format!("Could not read DOCX entry: {err}"))
        })?;
        let options = SimpleFileOptions::default().compression_method(entry.compression());
        let name = entry.name().to_string();
        if entry.is_dir() {
            writer
                .add_directory(&name, options)
                .map_err(|_| AppError::OperationFailed)?;
            continue;
        }
        let mut bytes = Vec::new();
        entry
            .read_to_end(&mut bytes)
            .map_err(|_| AppError::OperationFailed)?;
        if name == "word/document.xml" {
            bytes = transformed.clone().into_bytes();
        }
        writer
            .start_file(&name, options)
            .map_err(|_| AppError::OperationFailed)?;
        writer
            .write_all(&bytes)
            .map_err(|_| AppError::OperationFailed)?;
    }
    writer.finish().map_err(|_| AppError::OperationFailed)?;

    Ok(Some((temp_path.clone(), TempDocxGuard(temp_path))))
}

pub(crate) fn render_pandoc_preview_html_sync(path: String) -> Result<String> {
    let root = active_workspace_root()?;
    let pb = normalize_existing_path(&path)?;
    ensure_within_root(&root, &pb)?;
    let input_format = pandoc_input_format_for_path(&pb).ok_or_else(|| {
        AppError::InvalidOperation("Preview unavailable for this file format.".to_string())
    })?;

    let mut pandoc_input = pb.clone();
    let mut _page_break_guard = None;
    let mut page_size = None;
    if input_format == "docx" {
        if let Some((temp_path, guard)) = docx_with_page_break_sentinels(&pb)? {
            pandoc_input = temp_path;
            _page_break_guard = Some(guard);
        }
        page_size = docx_page_size_px(&pb).ok().flatten();
    }

    let pandoc_binary = resolve_pandoc_binary().unwrap_or_else(|| PathBuf::from("pandoc"));
    let output = Command::new(pandoc_binary)
        .arg("--from")
        .arg(input_format)
        .arg("--to")
        .arg("html5")
        .arg("--standalone")
        .arg("--self-contained")
        .arg("--wrap")
        .arg("none")
        .arg(&pandoc_input)
        .output()
        .map_err(|err| {
            if err.kind() == std::io::ErrorKind::NotFound {
                AppError::InvalidOperation(
                    "Pandoc is not available. Install it to preview this file type.".to_string(),
                )
            } else {
                AppError::OperationFailed
            }
        })?;

    if !output.status.success() {
        return Err(AppError::InvalidOperation(
            String::from_utf8(output.stderr)
                .ok()
                .and_then(|stderr| stderr.lines().next().map(str::to_owned))
                .filter(|line| !line.trim().is_empty())
                .unwrap_or_else(|| "Pandoc preview conversion failed.".to_string()),
        ));
    }

    let html = String::from_utf8(output.stdout).map_err(|_| AppError::OperationFailed)?;
    let html = unwrap_pandoc_list_blockquotes(html);
    let decorated = decorate_pandoc_preview_html(html, "Preview", page_size);
    Ok(decorated)
}

#[tauri::command]
pub async fn render_pandoc_preview_html(path: String) -> Result<String> {
    tauri::async_runtime::spawn_blocking(move || render_pandoc_preview_html_sync(path))
        .await
        .map_err(|_| AppError::OperationFailed)?
}
