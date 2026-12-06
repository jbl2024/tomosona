//! Workspace and external-open commands, plus the shared path/name validation
//! helpers used by the other filesystem modules. Re-exports the extracted
//! modules (fs_list, fs_mutation, fs_read, fs_preview, note_extraction) so
//! the Tauri command surface keeps a single import path.

#[cfg(windows)]
use std::os::windows::fs::MetadataExt;
use std::{
    fs,
    path::{Path, PathBuf},
};

use rfd::FileDialog;
use serde::{Deserialize, Serialize};

use crate::fs_mutation::resolve_destination;
use crate::{
    active_workspace_root, clear_active_workspace, set_active_workspace, workspace_watch,
    AppError, Result,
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
    use std::fs;

    use super::{
        open_external_url, open_path_external, reveal_in_file_manager, sanitize_external_url,
    };
    use crate::{activate_test_workspace, fs_test_dir};

    #[test]
    fn open_path_external_rejects_path_outside_workspace() {
        let workspace = fs_test_dir();
        let _guard = activate_test_workspace(&workspace);

        let outside_dir = fs_test_dir();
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
        let workspace = fs_test_dir();
        let _guard = activate_test_workspace(&workspace);

        let outside_dir = fs_test_dir();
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
