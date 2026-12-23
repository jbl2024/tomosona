# Proposal

## Why

Large filesystem and shell modules, duplicated helpers and gaps in workflow tests made internal changes harder to review. This bounded refactoring improves ownership and regression coverage while preserving existing user-facing behavior.

## What Changes

- Extract filesystem listing, reading, mutation, note extraction and preview implementations into focused Rust modules, preserving existing command signatures and re-exports.
- Move workspace entry forms, result routing, active protection status, terminal, utility modals, palette lifecycle, theme previews, overflow and zoom state into the controllers that own their workflows.
- Share the editor-sync logger and animation-frame fallback; gate targeted indexing/editor informational logs in development mode.
- Add real index build/search and compatible legacy-schema migration tests, frontmatter parsing/serialization coverage, controller tests and App-level workspace/modal integration tests.
- Document the sanitizer, snippet helpers and changed controller APIs; log meaningful failures at the targeted async handlers.
- Record the filesystem error-handling audit: user-facing paths already propagated Results, while the reported unwrap/expect calls belonged to tests.

## Capabilities

### New Capabilities

None. This change is an internal refactoring and test/documentation improvement, declared with `skip_specs: true`.

### Modified Capabilities

None. Existing product behavior and its main specifications are unchanged. The draft `code-quality` delta is withdrawn rather than introducing repository-wide guarantees that this implementation does not meet. AGENTS.md continues to govern engineering standards.

## Impact

- Frontend: App shell controllers, editor-sync and node-view helpers, shared logging/documentation, and associated tests.
- Backend: filesystem module boundaries and indexing tests; no Tauri command or frontend service contract changes.
- No dependency upgrades, deployment migration or CHANGELOG.md changes.

## Closure Scope

This closes the delivered incremental refactoring, not a complete codebase-quality audit. App.vue remains 2528 lines; fs_ops.rs and fs_preview.rs remain above 800 lines. Further shell/editor decomposition, remaining Rust splits, the complete TSDoc audit and known Rust warnings are deferred explicitly in tasks.md. Unfinished work is not marked implemented.
