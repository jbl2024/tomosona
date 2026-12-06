# Spec Delta

## Purpose

Defines internal quality requirements for the tomosona codebase: file size limits, deduplication of shared utilities, safe Rust error handling, test coverage on large modules, gated debug logging, and TSDoc compliance for exported APIs.

## ADDED Requirements

### Requirement: Shared utilities are not duplicated across modules
The codebase SHALL NOT contain identical or near-identical utility functions in multiple files. When a function is needed by more than one module, it SHALL live in a shared location under `src/shared/lib/` (frontend) or a dedicated module (backend).

#### Scenario: Editor sync logger deduplication
- **WHEN** both `useEditorFilesystemSync.ts` and `useEditorFileLifecycle.ts` need the same `logEditorSync` function
- **THEN** the function SHALL be extracted to `src/domains/editor/lib/editorSyncLogger.ts` and imported by both

#### Scenario: requestAnimationFrame fallback deduplication
- **WHEN** multiple tiptap node view components (`QuoteNodeView`, `CalloutNodeView`, `MermaidNodeView`, `HtmlNodeView`) need the same `requestAnimationFrame` polyfill pattern
- **THEN** the pattern SHALL be extracted to `src/shared/lib/raf.ts` and imported by all four components

### Requirement: Source files respect a maximum size guideline
Frontend Vue components and composables SHALL NOT exceed 800 lines. Rust modules SHALL NOT exceed 800 lines. Files exceeding this limit SHALL be split along clear ownership boundaries.

#### Scenario: App.vue decomposition
- **WHEN** `src/app/App.vue` exceeds 2000 lines
- **THEN** its inline reactive logic SHALL be extracted into dedicated composables under `src/app/composables/`, leaving App.vue as a shell composer under 800 lines

#### Scenario: fs_ops.rs decomposition
- **WHEN** `src-tauri/src/fs_ops.rs` exceeds 3000 lines
- **THEN** it SHALL be split into focused modules: `fs_list.rs` (directory listing), `fs_read.rs` (file reading), `fs_mutation.rs` (copy/move/delete), and `note_extraction.rs` (markdown note extraction)

### Requirement: Rust filesystem operations use safe error handling
User-facing filesystem commands in Rust SHALL propagate errors via `Result<T, E>` instead of panicking with `unwrap()` or `expect()`. Panic-prone calls SHALL be replaced in order of user impact.

#### Scenario: Mutation preflight error propagation
- **WHEN** `workspace_mutation_preflight.rs` encounters an IO error during preflight checks
- **THEN** it SHALL return `Err(InvokeError)` with a safe message instead of calling `unwrap()`

#### Scenario: fs_ops read error propagation
- **WHEN** `fs_ops.rs` fails to read a file (permissions, missing file, IO error)
- **THEN** it SHALL return a descriptive `Err` instead of calling `expect()`

### Requirement: Large modules have test coverage
Any frontend composable or component exceeding 300 lines, and any Rust module exceeding 200 lines, SHALL have an associated test file covering its main behavior paths and edge cases.

#### Scenario: Frontmatter properties composable tested
- **WHEN** `useFrontmatterProperties.ts` has 600+ lines of logic
- **THEN** a `useFrontmatterProperties.test.ts` file SHALL exist covering parsing, serialization, and error cases

#### Scenario: Markdown index module tested
- **WHEN** `markdown_index.rs` has 600+ lines of indexing logic
- **THEN** a `#[cfg(test)]` module SHALL exist within the file or in a sibling test file covering index build, query, and invalid input cases

#### Scenario: App shell component tested
- **WHEN** `App.vue` exceeds 2000 lines as a shell component
- **THEN** an `App.test.ts` SHALL exist covering mount, workspace switching, and modal orchestration flows

### Requirement: Debug logging is gated behind a flag
Console output in production code SHALL be limited to errors and warnings. Informational debug logs SHALL be gated behind `import.meta.env.DEV` or an explicit user-facing debug setting.

#### Scenario: Indexing controller logs gated
- **WHEN** `useAppIndexingController.ts` emits `console.info('[index] ...')` messages
- **THEN** those calls SHALL be wrapped in a dev-mode check or a debug logger utility that is silent in production builds

#### Scenario: Editor sync logs gated
- **WHEN** editor sync composables emit `console.info('[editor-sync] ...')` messages
- **THEN** those calls SHALL use the shared gated logger instead of raw `console.info`

### Requirement: Exported APIs have TSDoc documentation
Every exported function, type, or class in `src/shared/lib/` and `src/shared/api/` SHALL have a TSDoc comment describing its intent, side effects, and failure behavior, per AGENTS.md documentation standards.

#### Scenario: HTML sanitizer documented
- **WHEN** `src/shared/lib/htmlSanitizer.ts` exports `sanitizeHtmlForPreview`
- **THEN** the export SHALL have a TSDoc block describing what it sanitizes, what it preserves, and its failure mode on invalid input

### Requirement: Async error handlers do not silently swallow failures
Frontend `.catch()` handlers SHALL either propagate the error, display it to the user, or log it with context. A bare `.catch(() => undefined)` or `.catch(() => {})` SHALL only be used when the failure is genuinely inconsequential and a comment explains why.

#### Scenario: Quick open catch handler
- **WHEN** `useAppQuickOpen.ts` catches an error at line 521 with `.catch(() => {})`
- **THEN** the handler SHALL either log the error with context or add a comment explaining why the failure is safe to ignore

#### Scenario: Workspace mutation scheduler catch handler
- **WHEN** `workspaceMutationScheduler.ts` catches a queue error with `.catch(() => undefined)`
- **THEN** the handler SHALL log the error before continuing the queue, so failures are observable in dev tools
