# Design

## Context

Tomosona uses Tauri 2/Rust and Vue 3. The delivered work reduces concentrated responsibilities and protects existing workflows through focused and shell-level tests. The original plan also imposed repository-wide size, documentation and coverage guarantees; the approved closure narrows this change to the refactorings actually delivered.

## Goals / Non-Goals

**Delivered goals:**
- Separate filesystem implementation responsibilities without changing IPC contracts.
- Own shell state together with its workflow, rather than in a generic ref container.
- Deduplicate the targeted helpers, gate targeted debug logs and expose meaningful async failures.
- Cover frontmatter editing, index build/search, compatible schema migration, shell boot/workspace changes and modal transitions.
- Document changed exported APIs and the targeted shared helpers.

**Outside this closure:**
- Reducing App.vue or every Rust module below 800 lines.
- Extracting every remaining editor/pane handler or all shell assembly and presentation logic.
- Completing a repository-wide TSDoc or large-module coverage audit.
- Eliminating all Rust compiler warnings.
- New features, changes to product behavior/specifications, dependency upgrades or release/changelog work.

## Decisions

### 1. Incremental filesystem decomposition

Listing, reading, mutation, extraction and preview implementations live in their own modules. Existing filesystem exports and Tauri command contracts are retained. The filesystem layer is smaller, but the remaining oversized modules are follow-up work rather than a completed size guarantee.

### 2. State follows workflow ownership

Workspace entry forms own their state, modal lifecycle, validation and submission in useAppShellWorkspaceEntries. Result routing, active protection status, terminal, utility modals, palette lifecycle and theme selection have explicit controller boundaries. Overflow belongs to useAppShellChromeRuntime; its zoom actions share the ref owned by useAppShellPersistence. The generic useAppShellModalState container is removed. App.vue still assembles these controllers and retains some editor/pane logic.

### 3. Shared helpers keep their existing domain boundaries

The editor-sync logger lives in the editor domain. Generic animation-frame fallback and development logging helpers live in shared/lib. Informational indexing/editor logs use the gated logger. Intentional inconsequential catches retain explanations; the targeted unexpected failures log context at the handler that actually absorbs the rejection.

### 4. Audit error handling without unnecessary rewrites

The inspected user-facing Rust filesystem paths already returned Results. Test-only unwrap/expect calls did not justify production rewrites. Preserve Result propagation and existing safe IPC errors.

### 5. Tests verify behavior across the changed boundaries

Rust tests compile after extraction. Index tests write a real temporary workspace and search its FTS index. The migration test starts from a compatible version-3 lexical schema, preserves content and verifies a subsequent insert/search. Frontmatter tests exercise parsing, editing and YAML serialization. App tests keep domain views stubbed while exercising real shell props/events and controllers, including failure, cancellation, reopen and teardown paths. Background spellcheck warmup is mocked in shell tests because dictionary parsing is outside their responsibility.

### 6. Pure refactoring does not introduce a product specification

Use `skip_specs: true`. Withdraw the draft code-quality delta instead of publishing absolute file-size, documentation and test-coverage promises that are not established across the repository. No existing main spec is changed. Engineering rules in AGENTS.md remain applicable independently of this archive.

## Risks / Trade-offs

- More modules increase navigation, accepted in exchange for explicit ownership and smaller review units.
- App.vue remains large; further extraction needs a separate scoped plan that considers assembly and styles as well as handlers.
- Known Rust warnings remain (11 library warnings and 13 test-build warnings at review). They are recorded as deferred work, not reported as a clean build.
- Remaining work is retained under its original task IDs in tasks.md so scope reduction does not erase it or represent it as completed.

## Verification Evidence

Latest implementation checks: make test-front passed 268 files / 1779 tests with 1 todo, and npx vue-tsc --noEmit passed. Previously, cargo test --lib passed 151 tests; cargo check and cargo test --lib --no-run succeeded with the known warnings. Documentation-only closure does not rerun those code suites; validate the revised OpenSpec artifacts and verify archive placement instead.

## Migration Plan

No application or deployment migration. Keep the existing implementation commits. Archive only the approved delivered scope, retaining deferred work as plain follow-up bullets. No new active change is created by this closure.

## Open Questions

None for this bounded closure. Size enforcement, any future user-facing debug toggle and the follow-up decomposition strategy remain outside this change.
