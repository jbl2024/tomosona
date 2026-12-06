//! File reading commands: text, PDF, metadata, existence checks, and text writes.
//!
//! Extracted from fs_ops.rs to keep that module focused on listing and mutations.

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

