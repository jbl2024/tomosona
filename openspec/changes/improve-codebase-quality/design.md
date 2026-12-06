# Design

## Context

The tomosona codebase is a Tauri 2 + Vue 3 desktop app with a Rust backend. Frontend lives in `src/` (226 TS files, 97 Vue components, ~67k lines), backend in `src-tauri/src/` (22 Rust modules, ~10k lines). The project has 259 test files and a documented architecture (`src/app/ARCHITECTURE.md`), but several large files and duplicated utilities have accumulated. See proposal.md for the full motivation.

## Goals / Non-Goals

**Goals:**
- Reduce file sizes to improve readability and maintainability
- Eliminate duplicated utility code
- Make Rust error handling panic-safe on user-facing paths
- Close test coverage gaps on the largest modules
- Gate debug logging so production builds are quiet
- Ensure exported APIs are documented per AGENTS.md standards

**Non-Goals:**
- No dependency upgrades (per AGENTS.md policy)
- No behavioral changes to user-facing features
- No changes to Tauri command signatures or frontend service contracts
- No changes to `CHANGELOG.md` (managed by `make release`)
- No architectural restructuring beyond file-level decomposition

## Decisions

### 1. Incremental file splitting over big-bang refactor
**Decision**: Split `fs_ops.rs` and decompose `App.vue` incrementally, one module at a time, rather than rewriting everything at once.
**Rationale**: Each split is independently testable and reviewable. A big-bang rewrite risks introducing regressions across the whole filesystem layer.
**Alternative considered**: Extract all fs_ops functions into separate files in one pass — rejected because it would make the PR unreviewable and hard to verify.

### 2. Shared utility extraction into domain lib, not global shared
**Decision**: Put `logEditorSync` in `src/domains/editor/lib/` and the rAF polyfill in `src/shared/lib/raf.ts`.
**Rationale**: `logEditorSync` is editor-domain-specific; only the rAF polyfill is truly generic. This follows the existing pattern where domain logic stays in domain folders (per ARCHITECTURE.md ownership rules).
**Alternative considered**: Put everything in `src/shared/lib/` — rejected because it would violate the `domains -> app` dependency boundary and pollute the shared namespace.

### 3. Result-based error handling, not panic catching
**Decision**: Replace `unwrap()`/`expect()` with `?` propagation and `map_err` to `InvokeError` in user-facing Rust commands.
**Rationale**: Tauri commands already return `Result<T, E: Into<InvokeError>>`. Propagating errors is the idiomatic Tauri 2 pattern and gives the frontend a structured error to display.
**Alternative considered**: Wrap panics with `catch_unwind` — rejected because it hides bugs and doesn't give clean error messages.

### 4. Tests co-located with source, matching existing pattern
**Decision**: Add `useFrontmatterProperties.test.ts` next to the composable, and `#[cfg(test)]` modules inside Rust files (or sibling `*_test.rs`).
**Rationale**: The codebase already co-locates tests (259 `.test.ts` files next to sources). Consistency over novelty.

### 5. Dev-gated logger utility over scattered `import.meta.env.DEV` checks
**Decision**: Create a small `src/shared/lib/debugLog.ts` utility that checks `import.meta.env.DEV` once and exports `debugLog.info(...)`.
**Rationale**: A single utility is easier to audit and later replace with a user-facing debug toggle than N inline checks.
**Alternative considered**: Inline `if (import.meta.env.DEV)` everywhere — rejected because it scatters the gate logic and is harder to change later.

### 6. Silent catch handlers get a comment, not always a log
**Decision**: For `.catch(() => undefined)` in terminal/IO paths where failure is expected (e.g., closing an already-closed session), add a comment explaining why. For genuinely unexpected failures, add a `console.warn` with context.
**Rationale**: Not all swallowed errors are bugs — some are defensive. The spec requires a comment when the swallow is intentional, and a log when it's not.

## Risks / Trade-offs

- [Risk: Splitting `fs_ops.rs` could break module visibility or imports] → Mitigation: run `cargo check` after each extraction step; keep `pub` signatures unchanged.
- [Risk: Extracting logic from `App.vue` could introduce reactivity bugs] → Mitigation: extract one concern at a time, run `make test-front` after each step; existing composable tests cover the shell workflows.
- [Risk: Replacing `unwrap()` with `?` could change error messages shown to users] → Mitigation: use `map_err` to produce safe, user-friendly messages per AGENTS.md Tauri rules; verify error text in UI.
- [Risk: Adding tests to `App.vue` requires mocking many Tauri APIs] → Mitigation: follow existing test patterns in `src/app/composables/*.test.ts` which already mock the Tauri layer.
- [Trade-off: More files means more navigation overhead] → Accepted: the AGENTS.md philosophy prioritizes long-term readability over short-term file count.

## Migration Plan

No deployment migration needed — this is an internal refactoring. Rollback is `git revert` per commit. Each task in tasks.md is independently revertable.

## Open Questions

- Should the 800-line file size limit be enforced via a lint rule (e.g., ESLint `max-lines`) or just as a guideline? → Defer to implementation; start as a guideline, add lint later if violations recur.
- Should `debugLog` support a user-facing debug toggle in settings, or is dev-mode gating sufficient for now? → Defer; dev-mode gating solves the immediate problem.
