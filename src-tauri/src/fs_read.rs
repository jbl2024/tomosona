//! File reading commands: text, PDF, metadata, existence checks, and text writes.
//!
//! Extracted from fs_ops.rs to keep that module focused on workspace/external commands.

use base64::{engine::general_purpose::STANDARD, Engine};
use std::{
    fs,
    io::Read,
    time::{SystemTime, UNIX_EPOCH},
};

use crate::fs_ops::{
    ensure_parent_within_root, ensure_within_root, normalize_existing_path, normalize_path,
    FileMetadata,
};
use crate::fs_preview::{binary_file_extension_for_path, looks_like_text};
use crate::{active_workspace_root, AppError, Result};


#[tauri::command]
pub fn path_exists(path: String) -> Result<bool> {
    let root = active_workspace_root()?;
    let pb = normalize_path(&path)?;
    ensure_parent_within_root(&root, &pb)?;
    Ok(pb.exists())
}

#[tauri::command]
pub fn read_text_file(path: String) -> Result<String> {
    let root = active_workspace_root()?;
    let pb = normalize_existing_path(&path)?;
    ensure_within_root(&root, &pb)?;
    crate::page_protection::read_page(&pb)
}

#[tauri::command]
pub fn is_text_file(path: String) -> Result<bool> {
    let root = active_workspace_root()?;
    let pb = normalize_existing_path(&path)?;
    ensure_within_root(&root, &pb)?;
    if pb.is_dir() || binary_file_extension_for_path(&pb) {
        return Ok(false);
    }

    let mut file = fs::File::open(&pb)?;
    let mut buffer = Vec::with_capacity(8192);
    file.by_ref().take(8192).read_to_end(&mut buffer)?;
    Ok(looks_like_text(&buffer))
}

#[tauri::command]
pub fn read_pdf_data_url(path: String) -> Result<String> {
    let root = active_workspace_root()?;
    let pb = normalize_existing_path(&path)?;
    ensure_within_root(&root, &pb)?;
    let bytes = fs::read(&pb)?;
    let encoded = STANDARD.encode(bytes);
    Ok(format!("data:application/pdf;base64,{encoded}"))
}


fn system_time_to_unix_ms(value: SystemTime) -> Option<i64> {
    value
        .duration_since(UNIX_EPOCH)
        .ok()
        .and_then(|duration| i64::try_from(duration.as_millis()).ok())
}

#[tauri::command]
pub fn read_file_metadata(path: String) -> Result<FileMetadata> {
    let root = active_workspace_root()?;
    let pb = normalize_existing_path(&path)?;
    ensure_within_root(&root, &pb)?;
    let metadata = fs::metadata(&pb)?;

    let result = FileMetadata {
        created_at_ms: metadata.created().ok().and_then(system_time_to_unix_ms),
        updated_at_ms: metadata.modified().ok().and_then(system_time_to_unix_ms),
    };

    Ok(result)
}

#[tauri::command]
pub fn write_text_file(path: String, content: String) -> Result<()> {
    let _guard = crate::page_protection::page_io_guard()?;
    let root = active_workspace_root()?;
    let pb = normalize_path(&path)?;
    ensure_parent_within_root(&root, &pb)?;
    if pb.exists() && crate::page_protection::is_encrypted_page(&pb)? {
        return Err(AppError::InvalidOperation(
            "Use the editor to save a protected page.".into(),
        ));
    }
    fs::write(pb, content)?;
    Ok(())
}


#[cfg(test)]
mod tests {
    use std::fs;

    use super::*;
    use crate::{activate_test_workspace, fs_test_dir};

    #[test]
    fn is_text_file_detects_text_and_binary_samples() {
        let dir = fs_test_dir();
        let _guard = activate_test_workspace(&dir);
        let text_path = dir.join("script.ts");
        let binary_path = dir.join("image.png");
        fs::write(&text_path, "const value = 1;\n").expect("write text");
        fs::write(&binary_path, [0, 159, 146, 150]).expect("write binary");

        assert!(is_text_file(text_path.to_string_lossy().to_string()).expect("text"));
        assert!(!is_text_file(binary_path.to_string_lossy().to_string()).expect("binary"));
        fs::remove_dir_all(dir).expect("cleanup");
    }

    #[test]
    fn read_pdf_data_url_returns_a_browser_safe_data_uri() {
        let dir = fs_test_dir();
        let _guard = activate_test_workspace(&dir);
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
        let workspace = fs_test_dir();
        let _guard = activate_test_workspace(&workspace);

        let outside_dir = fs_test_dir();
        let outside = outside_dir.join("outside.pdf");
        fs::write(&outside, b"%PDF-1.4 test").expect("write outside");

        let result = read_pdf_data_url(outside.to_string_lossy().to_string());
        assert!(result.is_err());

        fs::remove_file(outside).expect("cleanup outside file");
        fs::remove_dir_all(outside_dir).expect("cleanup outside dir");
        fs::remove_dir_all(workspace).expect("cleanup workspace");
    }
}
