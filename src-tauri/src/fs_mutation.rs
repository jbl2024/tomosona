//! Filesystem mutation commands: create, rename, move, copy, duplicate, trash.
//!
//! Extracted from fs_ops.rs to keep that module focused on workspace/external commands.

use std::{
    fs,
    path::{Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};

use ignore::gitignore::Gitignore;

use crate::editor_sync::record_workspace_mutation_write_from_disk;
use crate::fs_list::{entry_is_dir, should_skip_dir, should_skip_non_dir_file};
use crate::fs_ops::{
    ensure_parent_within_root, ensure_within_root, normalize_existing_dir,
    normalize_existing_path, validate_name, ConflictStrategy, EntryKind, TRASH_DIR_NAME,
};
use crate::{active_workspace_root, AppError, Result};

fn split_name_and_extension(file_name: &str, is_dir: bool) -> (String, String) {
    if is_dir {
        return (file_name.to_string(), String::new());
    }

    if let Some((stem, ext)) = file_name.rsplit_once('.') {
        if !stem.is_empty() {
            return (stem.to_string(), format!(".{ext}"));
        }
    }

    (file_name.to_string(), String::new())
}

fn next_available_path(path: &Path) -> Result<PathBuf> {
    let Some(parent) = path.parent() else {
        return Err(AppError::InvalidPath);
    };

    let file_name = path
        .file_name()
        .and_then(|name| name.to_str())
        .ok_or(AppError::InvalidPath)?;

    let is_dir = path.is_dir() || path.extension().is_none();
    let (stem, ext) = split_name_and_extension(file_name, is_dir);

    for idx in 1..10_000 {
        let candidate_name = format!("{stem} ({idx}){ext}");
        let candidate_path = parent.join(candidate_name);
        if !candidate_path.exists() {
            return Ok(candidate_path);
        }
    }

    Err(AppError::OperationFailed)
}

pub(crate) fn resolve_destination(path: PathBuf, strategy: ConflictStrategy, is_dir: bool) -> Result<PathBuf> {
    if !path.exists() {
        return Ok(path);
    }

    match strategy {
        ConflictStrategy::Fail => Err(AppError::AlreadyExists),
        ConflictStrategy::Rename => next_available_path(&path),
        ConflictStrategy::Overwrite => {
            if is_dir || path.is_dir() {
                Err(AppError::InvalidOperation(
                    "Cannot overwrite an existing folder.".to_string(),
                ))
            } else {
                Ok(path)
            }
        }
    }
}

fn copy_dir_recursive(source: &Path, destination: &Path) -> Result<()> {
    fs::create_dir_all(destination)?;

    for entry in fs::read_dir(source)? {
        let entry = entry?;
        let source_path = entry.path();
        let destination_path = destination.join(entry.file_name());

        if source_path.is_dir() {
            copy_dir_recursive(&source_path, &destination_path)?;
        } else {
            fs::copy(&source_path, &destination_path)?;
        }
    }

    Ok(())
}

fn duplicate_file_name(path: &Path) -> Result<String> {
    let file_name = path
        .file_name()
        .and_then(|name| name.to_str())
        .ok_or(AppError::InvalidPath)?;

    let is_dir = path.is_dir();
    let (stem, ext) = split_name_and_extension(file_name, is_dir);
    Ok(format!("{stem} copy{ext}"))
}

pub(crate) fn directory_has_visible_children(
    canonical_root: &Path,
    dir: &Path,
    matcher: Option<&Gitignore>,
) -> Result<bool> {
    for entry in fs::read_dir(dir)? {
        let entry = entry?;
        let path = entry.path();
        let file_type = entry.file_type()?;
        let is_symlink = file_type.is_symlink();
        let is_dir = entry_is_dir(&file_type, &path);

        if should_skip_dir(canonical_root, matcher, &path, is_dir, is_symlink) {
            continue;
        }
        if is_dir {
            return Ok(true);
        }
        let is_file = if is_symlink {
            path.is_file()
        } else {
            file_type.is_file()
        };
        if is_file && !should_skip_non_dir_file(canonical_root, matcher, &path, is_symlink) {
            return Ok(true);
        }
    }
    Ok(false)
}

#[tauri::command]
pub fn create_entry(
    parent_path: String,
    name: String,
    kind: EntryKind,
    conflict_strategy: ConflictStrategy,
) -> Result<String> {
    let root = active_workspace_root()?;
    let parent = normalize_existing_dir(&parent_path)?;
    ensure_within_root(&root, &parent)?;

    let safe_name = validate_name(&name)?;
    let base_path = parent.join(safe_name);
    ensure_parent_within_root(&root, &base_path)?;

    let is_dir = matches!(kind, EntryKind::Folder);
    let destination = resolve_destination(base_path, conflict_strategy, is_dir)?;

    if is_dir {
        fs::create_dir_all(&destination)?;
    } else if destination.exists() {
        fs::write(&destination, "")?;
    } else {
        fs::File::create(&destination)?;
    }

    Ok(destination.to_string_lossy().to_string())
}

#[tauri::command]
pub fn rename_entry(
    path: String,
    new_name: String,
    conflict_strategy: ConflictStrategy,
) -> Result<String> {
    let _guard = crate::page_protection::page_io_guard()?;
    let root = active_workspace_root()?;
    let source = normalize_existing_path(&path)?;
    ensure_within_root(&root, &source)?;
    let source_canonical = fs::canonicalize(&source)?;

    let Some(parent) = source.parent() else {
        return Err(AppError::InvalidPath);
    };

    let safe_name = validate_name(&new_name)?;
    let base_destination = parent.join(safe_name);

    if source == base_destination {
        return Ok(source.to_string_lossy().to_string());
    }

    let destination = resolve_destination(base_destination, conflict_strategy, source.is_dir())?;

    if destination.exists() && source.is_file() {
        fs::remove_file(&destination)?;
    }

    fs::rename(&source, &destination)?;
    crate::page_protection::move_cached_paths(&source_canonical, &fs::canonicalize(&destination)?);
    if destination.is_file() {
        record_workspace_mutation_write_from_disk(&destination);
    }
    Ok(destination.to_string_lossy().to_string())
}

#[tauri::command]
pub fn duplicate_entry(path: String, conflict_strategy: ConflictStrategy) -> Result<String> {
    let root = active_workspace_root()?;
    let source = normalize_existing_path(&path)?;
    ensure_within_root(&root, &source)?;

    let Some(parent) = source.parent() else {
        return Err(AppError::InvalidPath);
    };

    let duplicate_name = duplicate_file_name(&source)?;
    let base_destination = parent.join(duplicate_name);
    let destination = resolve_destination(base_destination, conflict_strategy, source.is_dir())?;

    if source.is_dir() {
        copy_dir_recursive(&source, &destination)?;
    } else {
        if destination.exists() {
            fs::remove_file(&destination)?;
        }
        fs::copy(&source, &destination)?;
    }

    Ok(destination.to_string_lossy().to_string())
}

#[tauri::command]
pub fn move_entry(
    source_path: String,
    target_dir_path: String,
    conflict_strategy: ConflictStrategy,
) -> Result<String> {
    let _guard = crate::page_protection::page_io_guard()?;
    let root = active_workspace_root()?;
    let source = normalize_existing_path(&source_path)?;
    let target_dir = normalize_existing_dir(&target_dir_path)?;

    ensure_within_root(&root, &source)?;
    ensure_within_root(&root, &target_dir)?;
    let source_canonical = fs::canonicalize(&source)?;

    if source.is_dir() {
        let source_canonical = fs::canonicalize(&source)?;
        let target_canonical = fs::canonicalize(&target_dir)?;

        if target_canonical.starts_with(&source_canonical) {
            return Err(AppError::InvalidOperation(
                "Cannot move a folder into itself.".to_string(),
            ));
        }
    }

    let Some(file_name) = source.file_name() else {
        return Err(AppError::InvalidPath);
    };

    let base_destination = target_dir.join(file_name);

    if source == base_destination {
        return Ok(source.to_string_lossy().to_string());
    }

    let destination = resolve_destination(base_destination, conflict_strategy, source.is_dir())?;

    if destination.exists() && source.is_file() {
        fs::remove_file(&destination)?;
    }

    fs::rename(&source, &destination)?;
    crate::page_protection::move_cached_paths(&source_canonical, &fs::canonicalize(&destination)?);
    if destination.is_file() {
        record_workspace_mutation_write_from_disk(&destination);
    }
    Ok(destination.to_string_lossy().to_string())
}

#[tauri::command]
pub fn copy_entry(
    source_path: String,
    target_dir_path: String,
    conflict_strategy: ConflictStrategy,
) -> Result<String> {
    let root = active_workspace_root()?;
    let source = normalize_existing_path(&source_path)?;
    let target_dir = normalize_existing_dir(&target_dir_path)?;

    ensure_within_root(&root, &source)?;
    ensure_within_root(&root, &target_dir)?;

    if source.is_dir() {
        let source_canonical = fs::canonicalize(&source)?;
        let target_canonical = fs::canonicalize(&target_dir)?;
        if target_canonical.starts_with(&source_canonical) {
            return Err(AppError::InvalidOperation(
                "Cannot copy a folder into itself.".to_string(),
            ));
        }
    }

    let Some(file_name) = source.file_name() else {
        return Err(AppError::InvalidPath);
    };
    let base_destination = target_dir.join(file_name);
    let destination = resolve_destination(base_destination, conflict_strategy, source.is_dir())?;

    if source.is_dir() {
        copy_dir_recursive(&source, &destination)?;
    } else {
        if destination.exists() {
            fs::remove_file(&destination)?;
        }
        fs::copy(&source, &destination)?;
    }

    Ok(destination.to_string_lossy().to_string())
}

#[tauri::command]
pub fn trash_entry(path: String) -> Result<String> {
    let root = active_workspace_root()?;
    let source = normalize_existing_path(&path)?;
    ensure_within_root(&root, &source)?;

    let root_canonical = fs::canonicalize(&root)?;
    let source_canonical = fs::canonicalize(&source)?;
    if source_canonical == root_canonical {
        return Err(AppError::InvalidOperation(
            "Cannot move the working folder to trash.".to_string(),
        ));
    }

    let trash_dir = root.join(TRASH_DIR_NAME);
    fs::create_dir_all(&trash_dir)?;

    let file_name = source
        .file_name()
        .and_then(|name| name.to_str())
        .ok_or(AppError::InvalidPath)?;

    let timestamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|_| AppError::OperationFailed)?
        .as_secs();

    let destination = trash_dir.join(format!("{timestamp}_{file_name}"));
    let final_destination = if destination.exists() {
        next_available_path(&destination)?
    } else {
        destination
    };

    fs::rename(&source, &final_destination)?;
    Ok(final_destination.to_string_lossy().to_string())
}


#[cfg(test)]
mod tests {
    use std::fs;

    use super::*;
    use crate::editor_sync::recent_internal_write_for;
    use crate::fs_read::read_text_file;
    use crate::{activate_test_workspace, fs_test_dir};

    #[test]
    fn create_entry_renames_on_conflict() {
        let dir = fs_test_dir();
        let _guard = activate_test_workspace(&dir);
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
    fn duplicate_file_creates_copy() {
        let dir = fs_test_dir();
        let _guard = activate_test_workspace(&dir);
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
    fn move_entry_renames_on_conflict() {
        let dir = fs_test_dir();
        let _guard = activate_test_workspace(&dir);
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
        let dir = fs_test_dir();
        let _guard = activate_test_workspace(&dir);
        let source = dir.join("to-delete.md");
        fs::write(&source, "delete me").expect("write source");

        let trashed = trash_entry(source.to_string_lossy().to_string()).expect("trash");

        assert!(trashed.contains(".tomosona-trash"));
        assert!(PathBuf::from(trashed).exists());
        assert!(!source.exists());
        fs::remove_dir_all(dir).expect("cleanup");
    }

    #[test]
    fn rename_entry_changes_name() {
        let dir = fs_test_dir();
        let _guard = activate_test_workspace(&dir);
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
        let dir = fs_test_dir();
        let _guard = activate_test_workspace(&dir);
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
        let dir = fs_test_dir();
        let _guard = activate_test_workspace(&dir);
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
    fn copy_entry_works_for_files() {
        let dir = fs_test_dir();
        let _guard = activate_test_workspace(&dir);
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
}
