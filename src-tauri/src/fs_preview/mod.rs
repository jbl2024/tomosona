//! Preview rendering (images, spreadsheets, pandoc) for the quick-preview pane.
//!
//! Extracted from fs_ops.rs and split by pipeline: `image`, `spreadsheet`,
//! `pandoc`. Shared file-kind detection helpers and the preview CSP meta live
//! here because more than one pipeline consumes them.

mod image;
mod pandoc;
mod spreadsheet;

pub use image::*;
pub use pandoc::*;
pub use spreadsheet::*;

use std::path::Path;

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

pub(crate) fn preview_srcdoc_csp_meta() -> &'static str {
    r#"<meta http-equiv="Content-Security-Policy" content="default-src 'none'; base-uri 'none'; form-action 'none'; object-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; font-src 'self' data:; media-src data:">"#
}
