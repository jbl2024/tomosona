//! Workspace listing: recursive file walks, tree nodes, and ignore-rule filtering.
//!
//! Extracted from fs_ops.rs to keep that module focused on workspace/external commands.

use std::{fs, path::Path};

use ignore::gitignore::{Gitignore, GitignoreBuilder};

use crate::fs_mutation::directory_has_visible_children;
use crate::fs_ops::{
    ensure_within_root, normalize_existing_dir, DB_FILE_NAME,
    GITIGNORE_FILE_NAME, INTERNAL_DIR_NAME, TOMOSONA_IGNORE_FILE_NAME, TRASH_DIR_NAME, TreeNode,
};
use crate::workspace_paths::is_windows_hidden;
use crate::{active_workspace_root, AppError, Result};

pub(crate) fn is_markdown_file(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .map(|ext| ext.eq_ignore_ascii_case("md") || ext.eq_ignore_ascii_case("markdown"))
        .unwrap_or(false)
}

pub(crate) fn should_skip_file(path: &Path) -> bool {
    let Some(file_name) = path.file_name().and_then(|name| name.to_str()) else {
        return false;
    };

    file_name == DB_FILE_NAME
        || file_name.starts_with("tomosona.sqlite-")
        || (file_name.starts_with('.') && file_name != "." && file_name != "..")
}

pub(crate) fn should_skip_dir_name(name: &str) -> bool {
    name == TRASH_DIR_NAME || name == INTERNAL_DIR_NAME
}

pub(crate) fn build_ignore_matcher(root: &Path) -> Option<Gitignore> {
    let mut builder = GitignoreBuilder::new(root);

    let gitignore = root.join(GITIGNORE_FILE_NAME);
    if gitignore.is_file() {
        builder.add(gitignore);
    }

    let tomosona_ignore = root.join(TOMOSONA_IGNORE_FILE_NAME);
    if tomosona_ignore.is_file() {
        builder.add(tomosona_ignore);
    }

    builder.build().ok()
}

pub(crate) fn skip_by_ignore_rules(
    canonical_root: &Path,
    matcher: Option<&Gitignore>,
    path: &Path,
    is_dir: bool,
    is_symlink: bool,
) -> bool {
    let Some(matcher) = matcher else {
        return false;
    };

    // Entries produced by read_dir under an in-root directory strip lexically
    // against the canonical root. Canonicalize only for symlinks or exotic
    // paths, the only cases where resolution can change the relative path.
    let relative = match path.strip_prefix(canonical_root) {
        Ok(relative) if !is_symlink => relative.to_path_buf(),
        _ => {
            let candidate = if path.is_absolute() {
                path.to_path_buf()
            } else {
                canonical_root.join(path)
            };
            let canonical_candidate = fs::canonicalize(&candidate).unwrap_or(candidate);
            match canonical_candidate.strip_prefix(canonical_root) {
                Ok(relative) => relative.to_path_buf(),
                Err(_) => return false,
            }
        }
    };

    matcher
        .matched_path_or_any_parents(&relative, is_dir)
        .is_ignore()
}

/// Resolves an entry kind from `DirEntry::file_type`, which needs no extra
/// syscall for regular files/dirs; symlinks keep the stat-based behavior
/// because `file_type` does not follow them.
pub(crate) fn entry_is_dir(file_type: &fs::FileType, path: &Path) -> bool {
    if file_type.is_symlink() {
        path.is_dir()
    } else {
        file_type.is_dir()
    }
}

pub(crate) fn should_skip_dir(
    canonical_root: &Path,
    matcher: Option<&Gitignore>,
    path: &Path,
    is_dir: bool,
    is_symlink: bool,
) -> bool {
    if let Some(name) = path.file_name().and_then(|value| value.to_str()) {
        if should_skip_dir_name(name) {
            return true;
        }
        if is_dir && name.starts_with('.') && name != "." && name != ".." {
            return true;
        }
        if is_windows_hidden(path) {
            return true;
        }
    }

    skip_by_ignore_rules(canonical_root, matcher, path, true, is_symlink)
}

pub(crate) fn should_skip_non_dir_file(
    canonical_root: &Path,
    matcher: Option<&Gitignore>,
    path: &Path,
    is_symlink: bool,
) -> bool {
    if should_skip_file(path) || is_windows_hidden(path) {
        return true;
    }

    skip_by_ignore_rules(canonical_root, matcher, path, false, is_symlink)
}

pub(crate) fn collect_children(root: &Path, dir: &Path, matcher: Option<&Gitignore>) -> Result<Vec<TreeNode>> {
    // Canonicalize the root once per listing instead of once per entry.
    let canonical_root = fs::canonicalize(root).unwrap_or_else(|_| root.to_path_buf());
    let mut directories: Vec<TreeNode> = Vec::new();
    let mut files: Vec<TreeNode> = Vec::new();

    for entry in fs::read_dir(dir)? {
        let entry = entry?;
        let path = entry.path();
        let name = entry.file_name().to_string_lossy().to_string();
        let file_type = entry.file_type()?;
        let is_symlink = file_type.is_symlink();
        let is_dir = entry_is_dir(&file_type, &path);

        if should_skip_dir(&canonical_root, matcher, &path, is_dir, is_symlink) {
            continue;
        }

        if is_dir {
            directories.push(TreeNode {
                name,
                path: path.to_string_lossy().to_string(),
                is_dir: true,
                is_markdown: false,
                has_children: directory_has_visible_children(&canonical_root, &path, matcher)?,
                is_protected: false,
            });
            continue;
        }

        if should_skip_non_dir_file(&canonical_root, matcher, &path, is_symlink) {
            continue;
        }

        files.push(TreeNode {
            name,
            path: path.to_string_lossy().to_string(),
            is_dir: false,
            is_markdown: is_markdown_file(&path),
            has_children: false,
            is_protected: is_markdown_file(&path)
                && crate::page_protection::is_encrypted_page(&path)?,
        });
    }

    directories.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    files.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    directories.extend(files);
    Ok(directories)
}

fn collect_markdown_files_recursive(
    canonical_root: &Path,
    dir: &Path,
    out: &mut Vec<String>,
    matcher: Option<&Gitignore>,
) -> Result<()> {
    for entry in fs::read_dir(dir)? {
        let entry = entry?;
        let path = entry.path();
        let file_type = entry.file_type()?;
        let is_symlink = file_type.is_symlink();
        let is_dir = entry_is_dir(&file_type, &path);

        if is_dir {
            if should_skip_dir(canonical_root, matcher, &path, true, is_symlink) {
                continue;
            }
            collect_markdown_files_recursive(canonical_root, &path, out, matcher)?;
            continue;
        }

        if should_skip_non_dir_file(canonical_root, matcher, &path, is_symlink)
            || !is_markdown_file(&path)
        {
            continue;
        }

        let relative = path
            .strip_prefix(canonical_root)
            .map_err(|_| AppError::InvalidPath)?;
        out.push(relative.to_string_lossy().replace('\\', "/"));
    }

    Ok(())
}

fn collect_files_recursive(
    canonical_root: &Path,
    dir: &Path,
    out: &mut Vec<String>,
    matcher: Option<&Gitignore>,
) -> Result<()> {
    for entry in fs::read_dir(dir)? {
        let entry = entry?;
        let path = entry.path();
        let file_type = entry.file_type()?;
        let is_symlink = file_type.is_symlink();
        let is_dir = entry_is_dir(&file_type, &path);

        if is_dir {
            if should_skip_dir(canonical_root, matcher, &path, true, is_symlink) {
                continue;
            }
            collect_files_recursive(canonical_root, &path, out, matcher)?;
            continue;
        }

        if should_skip_non_dir_file(canonical_root, matcher, &path, is_symlink) {
            continue;
        }

        out.push(path.to_string_lossy().to_string());
    }

    Ok(())
}

/// Lists every file under the active workspace root in one recursive walk.
/// Applies the same skip rules as `list_children` (internal dirs, dotfiles,
/// ignore files), so the frontend gets the full file list in a single IPC.
#[tauri::command]
pub async fn list_workspace_files() -> Result<Vec<String>> {
    let root = active_workspace_root()?;
    tauri::async_runtime::spawn_blocking(move || list_workspace_files_sync(&root))
        .await
        .map_err(|_| AppError::OperationFailed)?
}

fn list_workspace_files_sync(root: &Path) -> Result<Vec<String>> {
    let mut out = Vec::new();
    let matcher = build_ignore_matcher(root);
    collect_files_recursive(root, root, &mut out, matcher.as_ref())?;
    out.sort_by_key(|path| path.to_ascii_lowercase());
    Ok(out)
}

#[tauri::command]
pub fn list_children(dir_path: String) -> Result<Vec<TreeNode>> {
    let root = active_workspace_root()?;
    let dir = normalize_existing_dir(&dir_path)?;
    ensure_within_root(&root, &dir)?;
    let matcher = build_ignore_matcher(&root);
    collect_children(&root, &dir, matcher.as_ref())
}

#[tauri::command]
pub async fn list_markdown_files() -> Result<Vec<String>> {
    let root = active_workspace_root()?;
    tauri::async_runtime::spawn_blocking(move || list_markdown_files_sync(&root))
        .await
        .map_err(|_| AppError::OperationFailed)?
}

fn list_markdown_files_sync(root: &Path) -> Result<Vec<String>> {
    let mut out = Vec::new();
    let matcher = build_ignore_matcher(root);
    collect_markdown_files_recursive(root, root, &mut out, matcher.as_ref())?;
    out.sort_by_key(|path| path.to_ascii_lowercase());
    Ok(out)
}

#[cfg(test)]
mod tests {
    use std::fs;

    use super::*;
    use crate::{activate_test_workspace, fs_test_dir};

    #[test]
    fn list_tree_excludes_internal_files() {
        let dir = fs_test_dir();
        let _guard = activate_test_workspace(&dir);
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
        let dir = fs_test_dir();
        let _guard = activate_test_workspace(&dir);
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
        let dir = fs_test_dir();
        let _guard = activate_test_workspace(&dir);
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
        let dir = fs_test_dir();
        let _guard = activate_test_workspace(&dir);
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
        let dir = fs_test_dir();
        let _guard = activate_test_workspace(&dir);
        let root = dir.as_path();
        let nested = root.join("docs");
        fs::create_dir_all(&nested).expect("mkdir");
        fs::write(root.join("a.md"), "x").expect("write a");
        fs::write(nested.join("b.markdown"), "x").expect("write b");
        fs::write(nested.join("c.txt"), "x").expect("write c");
        fs::create_dir_all(root.join(".tomosona")).expect("internal dir");
        fs::write(root.join(".tomosona").join("hidden.md"), "x").expect("write hidden");

        let all = list_workspace_files_sync(root).expect("list workspace");
        assert_eq!(all.len(), 3);
        assert!(all.contains(&nested.join("c.txt").to_string_lossy().to_string()));
        let files = list_markdown_files_sync(root).expect("list markdown");
        assert_eq!(
            files,
            vec!["a.md".to_string(), "docs/b.markdown".to_string()]
        );
        fs::remove_dir_all(dir).expect("cleanup");
    }

    #[test]
    fn list_markdown_files_respects_ignore_rules() {
        let dir = fs_test_dir();
        let _guard = activate_test_workspace(&dir);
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

        let files = list_markdown_files_sync(root).expect("list markdown");
        assert_eq!(files, vec!["a.md".to_string(), "docs/ok.md".to_string()]);
        fs::remove_dir_all(dir).expect("cleanup");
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
}
