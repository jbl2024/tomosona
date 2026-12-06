//! Pandoc preview: docx page-break sentinels, page metrics, HTML decoration
//! and the pandoc invocation that renders document previews.

use std::{
    env, fs,
    io::Read,
    path::{Path, PathBuf},
    process::Command,
    time::{SystemTime, UNIX_EPOCH},
};

use zip::{write::SimpleFileOptions, ZipArchive, ZipWriter};

use super::preview_srcdoc_csp_meta;
use crate::fs_ops::{ensure_within_root, normalize_existing_path};
use crate::{active_workspace_root, AppError, Result};

fn pandoc_input_format_for_path(path: &Path) -> Option<&'static str> {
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

fn unwrap_pandoc_list_blockquotes(html: String) -> String {
    html.replace("<li><blockquote><p>", "<li><p>")
        .replace("</p></blockquote></li>", "</p></li>")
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
const PAGE_BREAK_SENTINEL: char = '\u{E000}';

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
fn inject_page_break_sentinels(xml: &str) -> (String, usize) {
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
fn parse_pg_sz_px(xml: &str) -> Option<(u32, u32)> {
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
fn docx_page_size_px(path: &Path) -> Result<Option<(u32, u32)>> {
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

fn decorate_pandoc_html(html: String, title: &str, page_size: Option<(u32, u32)>) -> String {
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

fn resolve_pandoc_binary() -> Option<PathBuf> {
    pandoc_binary_candidates()
        .into_iter()
        .find(|candidate| candidate.is_file())
}

/// Removes the temporary docx copy when dropped.
struct TempDocxGuard(PathBuf);

impl Drop for TempDocxGuard {
    fn drop(&mut self) {
        let _ = fs::remove_file(&self.0);
    }
}

/// When the docx contains page breaks, writes a temporary copy of it with a
/// sentinel paragraph injected at each break and returns its path. The
/// original file is never modified. Returns `None` when there are no breaks.
fn docx_with_page_break_sentinels(path: &Path) -> Result<Option<(PathBuf, TempDocxGuard)>> {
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

fn render_pandoc_preview_html_sync(path: String) -> Result<String> {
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

#[cfg(test)]
mod tests {
    use std::io::Write;

    use super::*;
    use crate::{activate_test_workspace, fs_test_dir};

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
        let dir = fs_test_dir();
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
        let dir = fs_test_dir();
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
        let _guard = activate_test_workspace(&workspace);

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
    fn unwrap_pandoc_list_blockquotes_removes_list_quote_wrappers() {
        let html = "<ul><li><blockquote><p>Mode: challenge</p></blockquote></li><li><blockquote><p><strong>Rounds</strong>: 2</p></blockquote></li></ul>";

        let normalized = unwrap_pandoc_list_blockquotes(html.to_string());

        assert_eq!(
            normalized,
            "<ul><li><p>Mode: challenge</p></li><li><p><strong>Rounds</strong>: 2</p></li></ul>"
        );
        assert!(!normalized.contains("<blockquote>"));
    }
}
