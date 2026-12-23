//! Note extraction commands: inline note creation and block extraction to sibling notes.
//!
//! Extracted from fs_ops.rs to keep that module focused on workspace/external commands.

use std::{fs, path::PathBuf};

use serde::Serialize;

use crate::editor_sync::record_workspace_mutation_write_from_disk;
use crate::fs_list::is_markdown_file;
use crate::fs_mutation::create_entry;
use crate::fs_ops::{
    ensure_parent_within_root, ensure_within_root, normalize_existing_dir,
    normalize_existing_path, validate_name, ConflictStrategy, EntryKind,
};
use crate::{active_workspace_root, note_link_target, AppError, Result};

#[derive(Debug, Clone, Serialize)]
pub struct ExtractedNoteResult {
    pub path: String,
    pub link_target: String,
}

fn sanitize_extracted_note_stem(value: &str) -> String {
    let cleaned: String = value
        .chars()
        .map(|ch| {
            if matches!(
                ch,
                '/' | '\\' | ':' | '"' | '|' | '?' | '*' | '<' | '>' | '#' | '[' | ']' | '!'
            ) || ch.is_control()
            {
                ' '
            } else {
                ch
            }
        })
        .collect();
    let compact = cleaned.split_whitespace().collect::<Vec<_>>().join(" ");
    let trimmed = compact.trim().trim_matches('.');
    if trimmed.is_empty() {
        "Extrait".to_string()
    } else {
        trimmed.to_string()
    }
}

fn strip_known_block_prefix(line: &str) -> &str {
    let trimmed = line.trim();
    if let Some(rest) = trimmed.strip_prefix('#') {
        let heading = rest.trim_start_matches('#').trim();
        if !heading.is_empty() {
            return heading;
        }
    }

    if let Some(rest) = trimmed.strip_prefix("> ") {
        let quote = rest.trim();
        if !quote.is_empty() {
            return quote;
        }
    }

    for prefix in ["- [ ] ", "- [x] ", "- [X] ", "- ", "* ", "+ "] {
        if let Some(rest) = trimmed.strip_prefix(prefix) {
            let item = rest.trim();
            if !item.is_empty() {
                return item;
            }
        }
    }

    if let Some((leading, rest)) = trimmed.split_once(". ") {
        if !leading.is_empty() && leading.chars().all(|ch| ch.is_ascii_digit()) {
            let item = rest.trim();
            if !item.is_empty() {
                return item;
            }
        }
    }

    trimmed
}

fn derive_extracted_note_stem(content: &str) -> String {
    for line in content.replace("\r\n", "\n").lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        let candidate = strip_known_block_prefix(trimmed);
        return sanitize_extracted_note_stem(candidate);
    }

    "Extrait".to_string()
}

/// Creates a Markdown note exclusively and seeds its portable title heading.
#[tauri::command]
pub fn create_inline_note(parent_path: String, name: String) -> Result<String> {
    use std::io::Write;
    let root = active_workspace_root()?;
    let parent = normalize_existing_dir(&parent_path)?;
    ensure_within_root(&root, &parent)?;
    let supplied = name.trim();
    let stem = if supplied.to_ascii_lowercase().ends_with(".md") {
        &supplied[..supplied.len() - 3]
    } else {
        supplied
    };
    let stem = validate_name(stem)?;
    let file_name = validate_name(&format!("{stem}.md"))?;
    let destination = parent.join(file_name);
    ensure_parent_within_root(&root, &destination)?;
    let mut file = fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&destination)
        .map_err(|error| {
            if error.kind() == std::io::ErrorKind::AlreadyExists {
                AppError::AlreadyExists
            } else {
                error.into()
            }
        })?;
    if let Err(error) = file.write_all(format!("# {stem}").as_bytes()) {
        drop(file);
        let _ = fs::remove_file(&destination);
        return Err(error.into());
    }
    Ok(destination.to_string_lossy().to_string())
}

#[tauri::command]
pub fn create_extracted_note(source_path: String, content: String) -> Result<ExtractedNoteResult> {
    let root = active_workspace_root()?;
    let source = normalize_existing_path(&source_path)?;
    ensure_within_root(&root, &source)?;

    if !is_markdown_file(&source) {
        return Err(AppError::InvalidOperation(
            "Only markdown notes can be extracted into a linked note.".to_string(),
        ));
    }

    let note_content = content.replace("\r\n", "\n");
    if note_content.trim().is_empty() {
        return Err(AppError::InvalidOperation(
            "Selection is empty.".to_string(),
        ));
    }

    let Some(parent) = source.parent() else {
        return Err(AppError::InvalidPath);
    };

    let base_name = format!("{}.md", derive_extracted_note_stem(&note_content));
    let created_path = create_entry(
        parent.to_string_lossy().to_string(),
        base_name,
        EntryKind::File,
        ConflictStrategy::Rename,
    )?;
    let created = PathBuf::from(&created_path);

    if let Err(error) = fs::write(&created, &note_content) {
        let _ = fs::remove_file(&created);
        return Err(AppError::Io(error));
    }

    let created = fs::canonicalize(&created)?;
    record_workspace_mutation_write_from_disk(&created);
    let link_target = note_link_target(&root, &created)?;
    Ok(ExtractedNoteResult {
        path: created.to_string_lossy().to_string(),
        link_target,
    })
}


#[cfg(test)]
mod tests {
    use std::fs;

    use super::*;
    use crate::editor_sync::recent_internal_write_for;
    use crate::fs_read::read_text_file;
    use crate::{activate_test_workspace, fs_test_dir};

    #[test]
    fn inline_note_seeds_heading_and_never_overwrites_existing_files() {
        let dir = fs_test_dir();
        let _guard = activate_test_workspace(&dir);
        let root = dir.to_string_lossy().to_string();
        let path = create_inline_note(root.clone(), "Fresh Idea".into()).expect("create note");
        assert_eq!(fs::read_to_string(&path).unwrap(), "# Fresh Idea");
        assert!(create_inline_note(root.clone(), "Fresh Idea.md".into()).is_err());
        assert_eq!(fs::read_to_string(&path).unwrap(), "# Fresh Idea");
        assert!(create_inline_note(root.clone(), "../escape".into()).is_err());
        assert!(create_inline_note(root, "CON".into()).is_err());
        let outside = fs_test_dir();
        assert!(
            create_inline_note(outside.to_string_lossy().to_string(), "Outside".into()).is_err()
        );
        assert!(!outside.join("Outside.md").exists());
        fs::remove_dir_all(outside).expect("cleanup outside");
        fs::remove_dir_all(dir).expect("cleanup");
    }

    #[test]
    fn create_extracted_note_writes_content_next_to_source() {
        let dir = fs_test_dir();
        let _guard = activate_test_workspace(&dir);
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
        let dir = fs_test_dir();
        let _guard = activate_test_workspace(&dir);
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
        let dir = fs_test_dir();
        let _guard = activate_test_workspace(&dir);
        let source = dir.join("source.txt");
        fs::write(&source, "source").expect("write source");

        let result =
            create_extracted_note(source.to_string_lossy().to_string(), "Alpha".to_string());

        assert!(result.is_err());
        fs::remove_dir_all(dir).expect("cleanup");
    }
}
