# Changelog

## [20261223.2] - 2026-12-23

### Changed
- Merge pull request #175 from jbl2024/dependabot/npm_and_yarn/jsdom-31.0.1 (06804a8b)
- Merge pull request #183 from jbl2024/dependabot/npm_and_yarn/tailwindcss-4.3.5 (443f9643)
- Merge pull request #182 from jbl2024/dependabot/npm_and_yarn/vitejs/plugin-vue-6.1.1 (a5fcb3de)
- Merge pull request #180 from jbl2024/dependabot/npm_and_yarn/tauri-apps/cli-2.13.0 (da39b826)
- Merge pull request #178 from jbl2024/dependabot/cargo/src-tauri/tauri-build-2.7.4 (28c4985b)
- Merge pull request #181 from jbl2024/dependabot/cargo/src-tauri/notify-debouncer-full-0.8.0 (5e184aea)
- Merge pull request #179 from jbl2024/dependabot/cargo/src-tauri/unicode-normalization-0.1.26 (ee1a501f)
- Merge pull request #184 from jbl2024/codex/npm-security-updates (7eef1ee6)
- Merge pull request #174 from jbl2024/dependabot/cargo/src-tauri/comrak-1.3.0 (6c99a3d3)
- Merge pull request #177 from jbl2024/dependabot/npm_and_yarn/mermaid-12.4.1 (1e3dad2e)
- Merge pull request #176 from jbl2024/dependabot/cargo/src-tauri/calamine-0.39.0 (754714af)
- chore(deps): reconcile jsdom lockfile with npm security updates (c99fe0ae)
- test(editor): mount layout fixtures for computed styles in jsdom 31 (805ad91e)
- Merge branch 'main' into fix181 (5b946908)
- Merge branch 'main' into fix174 (d931ade3)
- Merge branch 'main' into fix175 (8d8d247c)
- chore(deps-dev): bump tailwindcss from 4.3.3 to 4.3.5 (cae9e6cc)
- chore(deps-dev): bump @vitejs/plugin-vue from 6.0.10 to 6.1.1 (9574dca6)
- chore(deps): bump notify-debouncer-full in /src-tauri (17f70778)
- chore(deps-dev): bump @tauri-apps/cli from 2.12.4 to 2.13.0 (76d8bf18)
- chore(deps): bump unicode-normalization in /src-tauri (4575c4ee)
- chore(deps): bump tauri-build from 2.7.1 to 2.7.4 in /src-tauri (c26a08b0)
- chore(deps): bump mermaid from 12.3.0 to 12.4.1 (b89f23ed)
- chore(deps): bump calamine from 0.36.1 to 0.39.0 in /src-tauri (1eaa3700)
- chore(deps-dev): bump jsdom from 30.1.3 to 31.0.1 (63a449e4)
- chore(deps): bump comrak from 0.56.0 to 1.3.0 in /src-tauri (5451a1c7)

### Fixed
- fix(deps): patch Vite, DOMPurify and es-toolkit security advisories (5b5bbca2)
- fix(watcher): align notify with notify-debouncer-full 0.8 (dddcf241)
- fix(docx): preserve table headers and inline formatting with comrak 1 (7f77236a)

## [20261223.1] - 2026-12-23

### Added
- feat(workspace): simplify note creation, navigation and editing controls (ec3fd895)
- feat(shell): streamline navigation, universal search and adaptive panels (b71d9ea0)
- feat(editor): add shared block format palette to selection toolbar and gutter (5bee77fb)

### Changed
- perf(startup): defer editor loading and move spellcheck and workspace scans off the UI thread (c56f3099)
- perf(editor): reuse ruler markers, cache coordinates and defer layout during typing (7da22fe7)
- perf(editor): skip list scans and update search incrementally during typing (c62f4462)
- perf(editor): skip redundant ruler rebuilds and batch geometry reads (e0084227)

## [20261208.1] - 2026-12-08

### Added
- feat(theme): add Newspaper theme and refine editor presentation (a92c9366)

## [20261206.5] - 2026-12-06

### Fixed
- fix(fs): deduplicate is_windows_hidden and drop dead FILE_ATTRIBUTE_HIDDEN from fs_ops (c2a562db)

## [20261206.4] - 2026-12-06

### Changed
- refactor(fs): finish responsibility split of fs_ops and fs_preview (4f706641)
- chore(lint): remove unused Rust imports (707ab94f)
- docs(openspec): finalize and archive codebase quality refactoring (9ff7ec45)
- refactor(app): move dictionary modal lifecycle into utility controller (dd90eed6)
- refactor(app): move overflow and zoom state into controllers (e6f6369c)
- refactor(app): move shell state into workflow controllers (f231c29f)
- refactor(app): extract palette routing and protection status (9350a30a)
- refactor(app): consolidate workspace entry form workflows (9b466bfb)
- refactor: improve codebase structure and test coverage (70b25b2b)

## [20261206.3] - 2026-12-06

### Changed
- style(editor): reduce editable blank line height (3801dcd1)

### Fixed
- fix(editor): keep block cursor full size on compact empty lines (d740b2f7)
- fix(editor): open linked notes at the first paragraph (66591207)
- fix(editor): reset holder scroll to top when opening a not-yet-loaded file via link (06f39f0e)

## [20261206.2] - 2026-12-06

### Added
- feat(preview): paginate docx preview into sheets using the document page size (599c1a8f)

### Fixed
- fix(preview): neutralize pandoc template body styles and tighten page margins (11531369)
- fix(preview): render pandoc/docx preview as a white page with normal line spacing (d9620d36)

## [20261206.1] - 2026-12-06

### Fixed
- fix(editor): derive title synchronously from path to avoid "Untitled" flash on note open (5c4b93b3)

## [20261205.3] - 2026-12-05

### Changed
- perf(startup): lazy-load highlight.js grammars and self-host fonts (6e1687ff)
- perf(startup): lazy-load heavy editor deps and slim the main bundle (6ed192b1)

## [20261205.2] - 2026-12-05

### Changed
- perf(editor): cache loaded documents by path+version so pane moves skip re-parsing (39a04c6e)
- perf(editor): parse inline HTML without DOM per paragraph and delay loading overlay by 2s (a045fa8e)
- perf(files): cut per-entry syscalls in tree listing and parallelize directory loads (3dec8afe)
- perf(editor): lazy-render mermaid diagrams near the viewport and debounce re-renders (8138bb1e)

### Fixed
- fix(editor): capture selection from editor state and restore selection, focus, then scroll on tab switch (b81bd3cd)
- fix(editor): preserve scroll position across tabs and panes (38e4da76)
- fix(editor): focus without scrolling on tab switch so the restored scroll stays put (77d2bf86)
- fix(editor): restore exact tab scroll via PM position anchor instead of raw pixel offset (e5b46618)
- fix(editor): keep loaded tab sessions on switch instead of force-reloading (ce0a1c88)
- fix(editor): preserve vertical alignment of Mermaid actor labels (e196e67b)

## [20261205.1] - 2026-12-05

### Added
- feat(editor): compact spacing and add note mode switching (f8378dc9)

### Changed
- test(editor): fix empty paragraph fixture typing (a2bd3263)
- perf(editor): reduce typing and loading overhead for large notes (5e520c27)
- perf(editor): coalesce scroll geometry updates (91e4734d)

## [20261203.1] - 2026-12-03

### Added
- feat(panes): add Close pane action to the pane tab list submenu (6bf5b286)

### Changed
- docs(agents): use make test-front for frontend verification (54b9c7e6)

### Fixed
- fix(editor): gate content-visibility block skipping to Chromium engines (6e259355)
- fix(panes): preserve caret, scroll and focus when moving an editor tab across panes (6808dcff)
- fix(panes): preserve caret and scroll when moving an editor tab across panes (9412df95)

## [20261202.3] - 2026-12-02

### Changed
- chore: doc (ab8d35db)

## [20261202.2] - 2026-12-02

### Changed
- refactor(page-protection): use TryFrom for XNonce slices after chacha20poly1305 0.11 (7bdcb800)
- Merge pull request #173 from jbl2024/dependabot/npm_and_yarn/mermaid-12.3.0 (2851e4af)
- Merge pull request #171 from jbl2024/dependabot/npm_and_yarn/vue-tsc-3.3.14 (148570e3)
- Merge pull request #172 from jbl2024/dependabot/npm_and_yarn/tiptap/extension-link-3.32.2 (76eb55ad)
- Merge pull request #167 from jbl2024/dependabot/npm_and_yarn/codemirror/legacy-modes-6.5.5 (a6cb39a6)
- Merge pull request #169 from jbl2024/dependabot/cargo/src-tauri/argon2-0.6.0 (7e0ece2e)
- Merge pull request #168 from jbl2024/dependabot/cargo/src-tauri/chacha20poly1305-0.11.0 (ade830fd)
- Merge pull request #166 from jbl2024/dependabot/cargo/src-tauri/serde_json-1.0.154 (48054c6f)
- Merge pull request #164 from jbl2024/dependabot/cargo/src-tauri/tauri-plugin-opener-2.7.2 (171ea2fe)
- Merge pull request #163 from jbl2024/dependabot/cargo/src-tauri/ignore-0.4.34 (a1989182)
- perf(editor): skip offscreen block rendering and make spellcheck incremental (29c02515)
- chore(deps): bump mermaid from 11.17.2 to 12.3.0 (d6a4fe6b)
- chore(deps): bump @tiptap/extension-link from 3.32.1 to 3.32.2 (e4fea02a)
- chore(deps-dev): bump vue-tsc from 3.3.11 to 3.3.14 (bcdead6f)
- chore(deps): bump argon2 from 0.5.3 to 0.6.0 in /src-tauri (f3b97b4e)
- chore(deps): bump chacha20poly1305 from 0.10.1 to 0.11.0 in /src-tauri (b8aab7f0)
- chore(deps): bump @codemirror/legacy-modes from 6.5.4 to 6.5.5 (7e41c74f)
- chore(deps): bump serde_json from 1.0.151 to 1.0.154 in /src-tauri (18a779f5)
- chore(deps): bump tauri-plugin-opener from 2.7.0 to 2.7.2 in /src-tauri (37825ad7)
- chore(deps): bump ignore from 0.4.33 to 0.4.34 in /src-tauri (179ee644)

### Fixed
- fix(deps): align tiptap and codemirror families for lockstep peer pins (615710b6)

## [20261202.1] - 2026-12-02

### Added
- feat(editor): hand local find query to global search on Cmd+Shift+F (f4612017)

### Changed
- perf(editor): reuse unchanged blocks and batch layout reads (3f7aba00)
- perf(editor): deduplicate toolbar updates during typing (b2298b8d)
- perf(editor): cache spellcheck results for unchanged text blocks (5b582da2)

### Fixed
- fix(editor): keep find toolbar outside the note scroll surface (97bf5ab1)

## [20261106.3] - 2026-11-06

### Changed
- test(editor): update companion panel style contract (c8690c15)

## [20261106.2] - 2026-11-06

### Added
- feat(editor): improve note companion panel and backlinks (d1fba854)

## [20261106.1] - 2026-11-06

### Fixed
- fix(editor): add keyboard exit from quotes and callouts (136a39b6)

## [20261105.4] - 2026-11-05

### Fixed
- fix(editor): preserve empty paragraph when splitting lists (991d7522)

## [20261105.3] - 2026-11-05

### Fixed
- fix(editor): improve list splitting and indentation (919df233)

## [20261105.2] - 2026-11-05

### Fixed
- fix(explorer): define file icon colors in theme tokens (c462e07d)

## [20261105.1] - 2026-11-05

### Added
- feat(explorer): add colorful file type icons (5c177fe2)

## [20261101.1] - 2026-11-01

### Added
- feat(panes): lock a note from its tab padlock (19b11e20)
- feat(panes): turn the tab strip into a navigation surface (0ab73967)
- feat(explorer): add the chronological journal view (c6fc4d0f)
- feat(explorer): explain disabled context menu actions (b7177795)
- feat(explorer): temporary read-only quick preview with protection rules (b9217c24)
- feat(explorer): hover-expand closed folders during drag (53888aa8)
- feat(explorer): group action bar for multi-selection (0837b339)
- feat(explorer): searchable move destination picker (3b984dff)
- feat(explorer): toggle tree row selection with Space (dc602c6a)
- feat(explorer): expose undo last operation in the toolbar menu (f3446e30)
- feat(workspace): undo receipts with validated restore and reference snapshots (085fb447)
- feat(editor): flush affected dirty buffers before link rewrites (ed51c511)
- feat(explorer): safe mutation planning, preflight routing, and inline rename extension (74fc0c17)
- feat(explorer): preflight workspace mutations (47462b6c)
- feat(explorer): add move preflight and editor location (e77c21c7)
- feat(editor): unlock protected notes inline (87dd257f)
- feat(explorer): create notes inline in folders (fe5c38cf)
- feat(explorer): preserve tree context and improve display (80b758e9)
- feat(explorer): improve local tree filtering (6c358936)

### Changed
- docs(openspec): archive transform-tab-navigation and sync its specs (0fb0b252)
- refactor(panes): drop the inert duplicate-view tab actions (e1c45183)
- docs(openspec): drop duplicate views from the tab navigation change (9e4a9339)
- docs(openspec): propose transform-tab-navigation change for the tab strip (ff669100)
- docs(openspec): archive transform-explorer-navigation and sync its specs (0abcf20f)
- test(explorer): remove timing flake from the pointerdown guard test (c048a99d)
- docs(openspec): plan explorer navigation improvements (6bba410e)

### Fixed
- fix(editor): use distinct icons for removing protection and locking (44755cf7)
- fix(explorer): reveal the protection note on hover (25ae59d1)
- fix(explorer): give the protection note an opaque surface (868be73c)
- fix(breadcrumb): reveal in the file manager and copy root-relative links (ea9f879b)
- fix(editor): place the caret after opening or creating a note (510e3f85)
- fix(explorer): render note previews in-app instead of via pandoc (472da8f2)
- fix(explorer): render toolbar options as a styled menu (6fa70ef2)
- fix(explorer): keep sorting stable during interactions (f3958eec)

## [20261031.4] - 2026-10-31

### Added
- feat(palette): context suggestions, selection actions, help mode, and personalization (P3) (f9144c0f)
- feat(palette): content search with reliable passage reveal (P2) (9d60a4d0)
- feat(palette): universal palette foundations (P1) (10c23847)
- feat(editor): sync note title with first level-1 heading (1f59f947)

### Changed
- chore(openspec): archive improve-command-palette and sync command-palette spec (0e213ae2)
- docs(openspec): propose improve-command-palette change with versioned source spec (f4895f77)
- chore(openspec): archive sync-filename-heading and sync note-title-heading spec (8e8d3843)
- test(editor): cover external rename and duplicate heading edge cases for title sync (0ac58f95)
- docs(agents): forbid manual CHANGELOG.md edits, managed by make release (bd77787d)
- fix changelog (2a024371)

### Fixed
- fix(editor): keep the native caret visible in every block input (1bda3a36)
- fix(editor): draw the block cursor inside callout, quote, mermaid, and html textareas (9b973d9a)

## [20261031.3] - 2026-10-31

### Added
- feat(editor): add terminal-style block cursor setting for note editor and source mode (b28476d4)

### Fixed
- fix(release): keep version stable during publication (82ffd6f1)

## [20261031.1] - 2026-10-31

### Added
- feat(protection): add password-protected pages (60317086)

### Changed
- test(editor): cover newlines in code blocks (8affe733)
- chore(openspec): update skills to 1.15.0 and add vibe variants (9deed002)
- docs(agents): never co-author commits (a21db5fa)
- chore(deps): update frontend dependencies (ec880c5b)
- chore(deps): upgrade jsdom and use Node 24 (9c1fcd4b)
- Merge pull request #152 from jbl2024/dependabot/cargo/src-tauri/tauri-plugin-opener-2.7.0 (c5b7c7c7)
- Merge pull request #154 from jbl2024/dependabot/cargo/src-tauri/tauri-2.12.1 (f4164097)
- Merge pull request #157 from jbl2024/dependabot/cargo/src-tauri/tauri-build-2.7.1 (b527bc63)
- Merge pull request #158 from jbl2024/dependabot/npm_and_yarn/vitest/coverage-v8-5.0.3 (69bdcfb1)
- Merge pull request #160 from jbl2024/dependabot/cargo/src-tauri/comrak-0.56.0 (6ca5de46)
- Set nodejs version (f6ce1ffa)
- Add openspec (38ca18cc)
- chore(deps): bump comrak from 0.55.0 to 0.56.0 in /src-tauri (d5b3b1a2)
- chore(deps-dev): bump @vitest/coverage-v8 from 5.0.2 to 5.0.3 (edf8180b)
- chore(deps): bump tauri-build from 2.7.0 to 2.7.1 in /src-tauri (b5c273ce)
- chore(deps): bump tauri from 2.12.0 to 2.12.1 in /src-tauri (1f68cf29)
- chore(deps): bump tauri-plugin-opener from 2.6.0 to 2.7.0 in /src-tauri (54d58415)

### Fixed
- fix(docx): upgrade rdocx to 0.16 (49a9f54a)

## [20260930.4] - 2026-09-30

### Fixed
- fix(markdown): preserve blank lines through editor saves (1f8bd256)
- fix(markdown): preserve visible blank lines (30a64105)

## [20260930.1] - 2026-09-30

### Changed
- chore(release): add automated release target (8f9e7af3)

### Fixed
- fix(editor): preserve inline command context in atomic blocks (fac0af43)

## [20260929.2] - 2026-09-29

### Added
- feat(editor): support commands in quote and callout text (74ecab4e)

## [20260929.1] - 2026-09-29

### Fixed
- fix: elements do not move when in editing mode (d9de4c9d)

## [20260928.5] - 2026-09-28

### Changed
- style(editor): lighten typography and table density (e8f6142b)

### Fixed
- fix(markdown): render every blank line (2f46cd78)

## [20260928.4] - 2026-09-28

### Changed
- refactor(editor): remove table column resizing (6b8e25e2)

### Fixed
- fix(editor): restore blue wikilink styling (e8a61049)

## [20260928.3] - 2026-09-28

### Changed
- chore: styles (fb3af68e)

## [20260928.2] - 2026-09-28

### Added
- feat(settings): add terminal and appearance preferences (eaaabdb9)

## [20260928.1] - 2026-09-28

### Added
- feat(editor): add portable emoji macro picker (0dbbacaf)

## [20260927.7] - 2026-09-27

### Fixed
- fix(terminal): configure Unix shells for Zsh line editing (12c9299e)

## [20260927.6] - 2026-09-27

### Fixed
- fix(editor): prioritize existing wikilink notes over creation (cfd0fc4e)

## [20260927.5] - 2026-09-27

### Changed
- test(editor): stabilize document loading and gutter interaction tests (8b7c169b)

### Fixed
- fix(editor): normalize block boundaries for note extraction (0ef68e20)
- fix(editor): render quote markdown with live preview (31ce7da6)
- fix(editor): avoid selecting trailing blocks on note open (8092c4d2)
- fix(callouts): resize source when opening callout editor (c4e4449b)
- fix(callouts): clear stale edit state when loading notes (5c438386)
- fix(callouts): render markdown content in callout previews (cc89fe90)

## [20260927.4] - 2026-09-27

### Fixed
- fix(deps): align Tauri frontend packages with Rust crates (47a8f950)

## [20260927.3] - 2026-09-27

### Added
- feat(spellcheck): add status bar disable button (b0c6e485)
- feat(spellcheck): add status bar enable action (128eddeb)
- feat(editor): elevate raw text editing experience (2388d699)

### Changed
- chore: changelog format (37ef1fc8)

## [20260927.2] - 2026-09-27

### Changed
- docs: add refactoring roadmap checklist (e9014315)

### Fixed
- fix(search): return note paths instead of snippets (3ba47751)

## [20260927.1] - 2026-09-27

### Changed
- chore(deps): remove unused frontend dependencies (3f0a8bd7)
- chore(deps): remove unused Rust dependencies (050732fb)
- chore(deps): update frontend dependencies (2b9d3495)
- style(rust): format backend sources (675d1fd1)
- chore(deps): update Rust dependencies (971d3132)

## [20260926.1] - 2026-09-26

### Added
- feat(ai): remove semantic search, Second Brain, and LLM residue (f307a054)
- feat: remove ai (659d6e49)
- feat: integrated terminal (b216ca20)

### Changed
- test: remove stale expectations for retired features (7b70080e)
- refactor: remove legacy feature residue (e7b3722a)
- docs: remove legacy AI references (868c8e7e)
- docs: remove legacy AI references (fb4c3a63)
- refactor(index): remove dead semantic/embedding code and disabled test module (6c234006)
- refactor(search): remove dead LLM/embedding helpers after semantic feature removal (dc579b06)
- refactor(ai): remove second brain settings and property generation (1e03dd34)
- refactor(settings): remove AI settings modal and loading (6c5a473c)
- refactor(properties): remove AI property generation controls (a3723c5e)
- refactor(ai): remove second brain backend and LLM services (7349d3cd)
- refactor(index): remove embeddings and semantic links (1928f6e3)
- refactor(alters): remove alter domain and integrations (e12b5348)
- refactor(cosmos)!: remove graph view and dedicated backend (092a532f)
- refactor(pulse)!: remove transformation engine and integrations (4dd6800a)
- refactor(editor): remove pulse selection toolbar action (406a00b4)
- chore: remove retired intelligence docs and dedicated tests (16572a3d)
- refactor(ui): remove retired intelligence surfaces (b937f246)
- chore: changelog (a2b32b02)

### Fixed
- fix(index): remove stale semantic path-context test and import from AI cleanup (8694208d)
- fix(index): preserve legacy databases after vector removal (ca9f0c75)
- fix(theme): restore Atom One Dark shell surface hierarchy (e43ba0ec)
- fix(terminal): preserve escape and toggle panel with cmd+j (1268666d)
- fix(editor): enable at macros in headings (8a6ee80c)

## [20260813.1] - 2026-08-13

### Changed
- chore(deps): bump mermaid-rs-renderer in /src-tauri (#140) (41ee74b)
- chore(deps-dev): bump @tauri-apps/cli from 2.11.2 to 2.11.4 (#131) (8dbad93)
- chore(deps): bump thiserror from 2.0.18 to 2.0.19 in /src-tauri (#133) (bcdea83)
- chore(deps): bump futures-util from 0.3.32 to 0.3.33 in /src-tauri (#139) (dff5a12)
- chore(deps): bump open from 5.3.6 to 5.4.0 in /src-tauri (#138) (bb9a099)
- chore(deps): bump ignore from 0.4.25 to 0.4.30 in /src-tauri (#137) (e6de29c)
- chore(deps-dev): bump vite from 8.1.3 to 8.1.5 (#134) (4eee162)
- chore(deps-dev): bump autoprefixer from 10.5.2 to 10.5.4 (#132) (4185ac3)
- chore(deps): bump actions/setup-node from 6 to 7 (#130) (1046cce)

## [20260716.4] - 2026-07-16

### Added
- feat(navigation): add Home button to top-right toolbar (1327a22)

### Changed
- chore: i18n (df80179)

### Fixed
- fix: tests (7173546)
- fix(status-bar): conditionally render link count button and improve pluralization (53fb5bb)

## [20260716.3] - 2026-07-16

### Fixed
- fix(tabs): reveal the active document tab (3f6e42b)

## [20260716.2] - 2026-07-16

### Fixed
- fix(ci): force apt downloads over IPv4 (2df0b44)

## [20260716.1] - 2026-07-16

### Added
- feat(editor): replace minimap with signal navigation ruler (53bb88f)

## [20260715.1] - 2026-07-15

### Fixed
- fix(editor): preserve empty markdown bullet items (68e32e7)
- fix(editor): keep typed text outside pasted links (0b60805)

## [20260712.5] - 2026-07-12

### Added
- feat(assets): upload files into workspace assets directory (3c0e948)

### Fixed
- fix(assets): store imported file paths relative to notes (bd0f0b6)

## [20260712.4] - 2026-07-12

### Fixed
- fix(editor): left-align minimap content (1093295)
- fix(editor): stabilize minimap across document sessions (4c34780)
- fix(editor): render nested document blocks in minimap (d2d0ec2)

## [20260712.3] - 2026-07-12

### Added
- feat(editor): add document minimap (2092334)

### Fixed
- fix(release): encode date versions within WiX limits (98b6fd5)

## [20260712.2] - 2026-07-12

### Added
- feat(editor): add document minimap (2092334)

## [20260712.1] - 2026-07-12

### Added
- feat(release): automate date-based version generation (49a759c)

### Changed
- chore(deps): bump tauri-build from 2.6.2 to 2.6.3 in /src-tauri (#128) (f42c1f5)
- chore(deps): bump rusqlite from 0.39.0 to 0.40.1 in /src-tauri (#126) (57834ca)
- chore(deps): bump @floating-ui/vue from 1.1.11 to 2.0.1 (#124) (66eddfa)
- chore(deps): bump fastembed from 5.16.0 to 5.17.2 in /src-tauri (#125) (d64dccb)
- chore(deps): bump calamine from 0.35.0 to 0.36.0 in /src-tauri (#127) (9d7d439)
- chore(deps): bump open from 5.3.5 to 5.3.6 in /src-tauri (#129) (74b5d41)

### Fixed
- fix(build): pin sqlite dependencies to stable-compatible versions (0973c16)

## [0.40.1] - 2026-07-09

### Fixed
- fix(window): patch tao wayland decorations (5716408)

## [0.40.0] - 2026-07-09

### Changed
- chore: bump tiptap to v3.27.3 (c70a65c)
- chore: bump tiptap version to 3.27.1 (f50647a)
- chore(deps): bump serde_json from 1.0.149 to 1.0.150 in /src-tauri (#119) (98a94a0)
- chore(deps): bump genai from 0.5.3 to 0.6.5 in /src-tauri (#121) (aea26a8)
- chore(deps-dev): bump @vitejs/plugin-vue from 6.0.4 to 6.0.7 (#112) (b218ae6)
- chore(deps): bump actions/checkout from 6 to 7 (#122) (2da0236)
- chore(deps): bump actions/cache from 5 to 6 (#123) (8d63133)
- chore(deps): bump fastembed from 5.13.4 to 5.16.0 in /src-tauri (#120) (21c12b2)
- chore(deps): bump calamine from 0.34.0 to 0.35.0 in /src-tauri (#110) (5f7fb59)
- chore(deps): bump open from 5.3.4 to 5.3.5 in /src-tauri (#108) (4306a61)

## [0.39.1] - 2026-06-06

### Changed
- build(tauri): bump tauri tooling to 2.11.2 (65ece9c)

## [0.39.0] - 2026-05-11

### Changed
- chore(deps): bump tauri from 2.10.3 to 2.11.1 in /src-tauri (#105) (58ca749)
- chore(deps): bump @tauri-apps/plugin-opener from 2.5.3 to 2.5.4 (#106) (cc377a4)
- chore(deps): bump fastembed from 5.13.3 to 5.13.4 in /src-tauri (#107) (476b9a4)
- chore(deps): bump tauri-plugin-opener from 2.5.3 to 2.5.4 in /src-tauri (#102) (c3e39e9)
- chore(deps): bump tauri-build from 2.5.6 to 2.6.1 in /src-tauri (#100) (d958064)
- chore: bump tiptap version to 3.23.1 (c9b6aeb)

## [0.38.8] - 2026-05-10

### Fixed
- fix(pulse): allow opening note pulse for empty notes (28a5d16)

## [0.38.7] - 2026-05-10

### Added
- feat(settings): add global LLM system prompt (8d293dc)
- feat(pulse): replace modal with dedicated right panel (ec3525d)
- feat(editor): source at templates from workspace templates (2b9c90d)
- feat(editor): expand contextual at macros (2c15ab9)

### Changed
- style(pulse): render markdown tables with editor table styling (4b090cf)
- style(pulse): compact preview controls with icons (0541579)

### Fixed
- fix(settings): constrain modal height with scrollable body (b11b041)
- fix(editor): remove placeholder context macros (586ae79)
- fix(editor): keep at menu open for empty results (77fa512)
- fix(editor): remove redundant deadline macro (c6334b0)
- fix(editor): keep argument macros visible in menu (145db0f)
- fix(editor): insert task macros as checklists (34a80ba)

## [0.38.6] - 2026-05-09

### Changed
- eat(notes): add today prefix shortcut to new note modal (ea8379d)

## [0.38.5] - 2026-05-09

### Added
- feat(shortcuts): prefill new note path from active directory (577fd90)
- feat(shortcuts): open new note modal with mod n (9a1ed69)

### Changed
- chore(deps): bump @tiptap/starter-kit from 3.20.1 to 3.22.4 (78f60d2)
- chore(deps): bump marked from 17.0.4 to 18.0.3 (d46db5b)
- chore(deps): bump mermaid-rs-renderer from v0.2.1 to v0.2.2 in /src-tauri (35f6a63)
- chore(deps-dev): bump typescript from 5.6.3 to 6.0.3 (177cf0c)
- chore(deps): bump @tiptap/extension-code-block-lowlight from 3.22.3 to 3.22.4 (65dcc6b)
- chore(deps-dev): bump autoprefixer from 10.4.27 to 10.5.0 (94a3ff6)
- chore(deps): bump fastembed from 5.13.2 to 5.13.3 in /src-tauri (06b5721)
- chore(deps): bump zip from 8.5.1 to 8.6.0 in /src-tauri (416a599)
- chore(deps): bump blake3 from 1.8.4 to 1.8.5 in /src-tauri (983d665)
- chore(deps): bump open from 5.3.3 to 5.3.4 in /src-tauri (98b09b4)

## [0.38.4] - 2026-04-21

### Fixed
- fix(editor): resolve embedded wikilink aliases in preview (ccaba2f)

## [0.38.3] - 2026-04-19

### Fixed
- fix(editor): restore editor focus flows (#88) (88ed177)

## [0.38.2] - 2026-04-18

### Changed
- refactor(editor): remove first-block focus helpers (c4ef715)

### Fixed
- fix(editor): normalize adjacent markdown lists on load (065eaba)
- fix(editor): keep tab navigation inside list items (6febfea)

## [0.38.1] - 2026-04-18

### Added
- feat(editor): refine active note menu hierarchy and collapse behavior (03e832f)

### Fixed
- fix(tauri): silence backend log spam (e30533e)

## [0.38.0] - 2026-04-17

### Added
- feat(editor): open generic text files in source mode (ee92186)
- feat(editor): add CodeMirror source mode (2c1859e)

### Changed
- chore(release): prepare v0.37.7 (5448b94)

### Fixed
- fix(editor): keep empty new notes focusable (6821690)
- fix(editor): make top-level toc adapt to sparse headings (e729e88)

## [0.37.7] - 2026-04-17

### Fixed
- fix(editor): make top-level toc adapt to sparse headings (e729e88)

## [0.37.6] - 2026-04-17

### Changed
- test(editor): add exhaustive link routing and wikilink resolution coverage (da3cc5a)

### Fixed
- fix(shell): resolve path-like wikilinks from workspace root (7608b93)

## [0.37.5] - 2026-04-16

### Fixed
- fix(alters): refresh alter lists across shared views (ab4d204)

## [0.37.4] - 2026-04-16

### Fixed
- fix(shell): resolve relative markdown index targets from workspace file list (f336c76)
- fix(editor): open relative markdown links in embedded previews (c7b9f64)

## [0.37.3] - 2026-04-15

### Fixed
- fix(editor): hide gutter badge when split panes are too narrow (dc916d7)

## [0.37.2] - 2026-04-15

### Added
- feat(tabs): add tab context menu and middle-click close (c574eae)

### Fixed
- fix(tabs): make context menu keyboard navigation independent from focus (2435880)
- fix(tabs): prevent text selection on context click (bd01148)

## [0.37.1] - 2026-04-14

### Added
- feat(editor): add media browser for asset sources (ef2d396)

## [0.37.0] - 2026-04-14

### Added
- feat(editor): add asset edit toggle and preview modal (dc3165b)
- feat(editor): add dedicated asset image blocks (d4c4ab2)

### Changed
- test(editor): include asset slash command in ordering spec (4f946da)

### Fixed
- fix(editor): resolve bare note links from current directory (f7c8e66)
- fix(file-inspector): preview image files inline (9a39a43)
- fix(editor): support relative markdown links (0505466)

## [0.36.2] - 2026-04-13

### Changed
- test(settings): fix AppSettingsView mock typing (776aabb)

### Fixed
- fix(ai): improve settings management (892e38c)

## [0.36.1] - 2026-04-12

### Fixed
- fix(editor): defer inline toolbar until mouse selection ends (016f07e)

## [0.36.0] - 2026-04-12

### Changed
- chore(deps): bump @tiptap/extension-table-row from 3.20.0 to 3.22.3 (#86) (ec05694)
- chore(deps): bump mermaid from 11.12.3 to 11.14.0 (#85) (e9f9376)
- chore(deps): bump @tiptap/extension-link from 3.20.1 to 3.22.3 (#84) (4d7ee72)
- chore(deps): bump zip from 8.5.0 to 8.5.1 in /src-tauri (#83) (eab5cd9)
- chore(deps-dev): bump postcss from 8.5.8 to 8.5.9 (#82) (ac0f491)
- chore(deps): bump fastembed from 5.13.0 to 5.13.2 in /src-tauri (#81) (68a6c6c)
- chore(deps-dev): bump @tailwindcss/postcss from 4.2.1 to 4.2.2 (#80) (929aaf6)
- chore(deps): bump softprops/action-gh-release from 2 to 3 (#79) (0396cfd)

## [0.35.5] - 2026-04-12

### Fixed
- fix(preview): harden pandoc html injection (155d9e1)

## [0.35.4] - 2026-04-12

### Fixed
- fix(journal): nest daily notes by year and month (970dc49)

## [0.35.3] - 2026-04-12

### Fixed
- fix(editor): remove unused macro group helper from @ menu (1c2c88d)

## [0.35.2] - 2026-04-12

### Added
- feat(editor): add @ macro insertion flow (80d8fc0)
- feat(notes): add template picker to new note modal (6035b47)

### Changed
- docs: refresh README and start guide for current note and pulse flows (a64cf09)
- test(app): align new note shell flow assertion with current behavior (05ee1f8)
- style(gutter): increase opacity (788df7d)

### Fixed
- fix(editor): remove redundant macro group label from @ menu (de479c0)
- fix(editor): narrow at-menu test fixture type (0d79dcd)
- fix(editor): focus first empty block on new notes (1b0a33e)
- fix(editor): handle markdown clipboard pastes (94e0597)
- fix(explorer): block right-click from starting drag (686145f)

## [0.35.1] - 2026-04-11

### Added
- feat(pulse): preserve panel draft state across close and reopen (18e2b60)
- feat(pulse): add copy button for generated preview (37ece67)
- feat(pulse): add note-level pulse entrypoint and broaden selection actions (595e3bb)
- feat(pulse): add format action and grouped dropdown sections (066979b)
- feat(editor): replace copy menu ellipsis with clipboard icon (b547bc1)

### Changed
- Merge pull request #78 from jbl2024/claude/determined-faraday (2ab800d)
- style(editor): rendre le gutter toolbar plus discret au repos (8b283fb)

### Fixed
- fix(editor): keep inline toolbar width fixed (cc26e59)
- fix(editor): keep inline toolbar inside viewport (bac5b42)
- fix(editor): refresh inline toolbar on holder scroll (290e60b)
- fix(pulse): render markdown previews with marked (cca70d9)
- fix(editor): parse pulse markdown before insertion (d58219b)
- fix(editor): apply block actions to multi-block selections (362324e)
- fix(editor): render block menu outside inline toolbar (cf2e63c)
- fix(editor): remove duplicate wrapper around block menu (53a4c37)
- fix(editor): expose block actions in selection toolbar (afcd625)
- fix(editor): split multiline paragraphs into list items (c04d3ec)

## [0.35.0] - 2026-04-11

### Changed
- test: add unit tests for echoes, explorerTreeUtils, propertyTypes, frontmatter (#77) (bb46e3b)
- Merge pull request #75 from jbl2024/dependabot/cargo/src-tauri/comrak-0.52.0 (183cd8f)
- Merge pull request #71 from jbl2024/dependabot/npm_and_yarn/tiptap/extension-table-header-3.22.2 (66b802d)
- chore(deps): bump comrak from 0.51.0 to 0.52.0 in /src-tauri (c557137)
- chore(deps): bump @tiptap/extension-table-header from 3.20.0 to 3.22.2 (1de3bb8)
- Merge pull request #74 from jbl2024/dependabot/npm_and_yarn/vue-3.5.32 (4d4fe36)
- Merge pull request #73 from jbl2024/dependabot/npm_and_yarn/vue-dnd-kit/core-2.4.4 (113fd5b)
- Merge pull request #72 from jbl2024/dependabot/cargo/src-tauri/zip-8.5.0 (b5dafb0)
- Merge pull request #70 from jbl2024/dependabot/cargo/src-tauri/sqlite-vec-0.1.9 (67cfed3)
- Merge pull request #69 from jbl2024/dependabot/npm_and_yarn/tiptap/extension-code-block-lowlight-3.22.2 (5f808ee)
- Merge pull request #68 from jbl2024/dependabot/npm_and_yarn/tiptap/extension-list-3.22.2 (7484e65)
- Merge pull request #67 from jbl2024/dependabot/cargo/src-tauri/blake3-1.8.4 (5703115)
- chore(deps): bump vue from 3.5.29 to 3.5.32 (d2e6030)
- chore(deps): bump @vue-dnd-kit/core from 2.2.0 to 2.4.4 (ba098f4)
- chore(deps): bump @tiptap/extension-list from 3.20.1 to 3.22.2 (eacf6dc)
- chore(deps): bump @tiptap/extension-code-block-lowlight (dfa0394)
- chore: add .claude to gitignore (24e2e11)
- Merge pull request #76 from jbl2024/claude/infallible-dubinsky (2c2e6c1)
- refactor(editor): remove block drag affordance and dead gutter plumbing (ba52438)
- chore(deps): bump zip from 8.4.0 to 8.5.0 in /src-tauri (510a25c)
- chore(deps): bump sqlite-vec from 0.1.7 to 0.1.9 in /src-tauri (9bcceb9)
- chore(deps): bump blake3 from 1.8.3 to 1.8.4 in /src-tauri (0eeb29b)

### Fixed
- fix(ci): package-lock.json (e12d754)
- fix(editor): anchor gutter toolbar to editor left edge for indented blocks (8a11827)
- fix(editor): clarify gutter menu and drag controls (31422a0)
- fix(editor): polish toolrefactor(editor): replace hover-driven gutter with a selection-based controller (c8dc163)

## [0.34.1] - 2026-04-10

### Changed
- chore: remove note-open perf tracing and open trace debug plumbing (74e1a23)

## [0.34.0] - 2026-04-10

### Changed
- test(app): add missing workspaceApi mock export (d2b218b)
- refactor(app-shell): remove mutable proxy wiring from App.vue (688e5ba)
- test(app-shell): cover root workflow orchestration (c95e5e1)
- refactor(app-shell): move remaining root glue out of App.vue (56d2065)
- refactor(app-shell): move modal and focus glue out of App.vue (5ff567c)

### Fixed
- fix(ui): normalize icon button padding (53ac864)
- fix(indexing): refresh semantic links without long debounce (5b52b92)
- fix(open-flow): surface backlink load errors (330fa4a)
- fix(shell): count backlinks from the real backlink list (17928a3)
- fix(workspace): load workspace files on open (c97e9b8)
- fix(shell): handle editor relay failures in fs sync (6794f08)
- fix(history): normalize cosmos snapshot query on read (814d98c)
- fix(history): reject legacy second brain sessions snapshots (5ddee91)
- fix(shell): derive modal prefixes case-insensitively (e78915d)
- fix(shell): compare workspace paths with segment boundaries (c3ba141)
- fix(backend): normalize relative workspace paths (ecc3365)

## [0.33.13] - 2026-04-09

### Fixed
- fix(release): accept makepkg package extensions in arch workflow (81bc53c)

## [0.33.12] - 2026-04-09

### Fixed
- fix(release): stabilize archlinux package build (e1885cf)

## [0.33.11] - 2026-04-09

### Fixed
- fix(release): use makepkg packagelist for arch artifact path (726ad23)

## [0.33.10] - 2026-04-09

### Fixed
- fix(release): keep arch pkgdest writable for builder (d1f4637)

## [0.33.9] - 2026-04-09

### Changed
- ci(release): normalize arch and fedora packaging workflows (03459fc)
- chore(release): fix builds (b8a4225)

## [0.33.8] - 2026-04-08

### Fixed
- fix(release): set explicit pkgdest for archlinux packages (29784c4)

## [0.33.7] - 2026-04-08

### Fixed
- fix(release): locate arch package artifact after makepkg (bb83a10)

## [0.33.6] - 2026-04-08

### Fixed
- fix(fedora): add openssl-devel for openssl-sys (2d8fb26)

## [0.33.5] - 2026-04-08

### Fixed
- fix(fedora): drop unsupported autosetup quiet flag (29591bd)

## [0.33.4] - 2026-04-08

### Fixed
- fix(release): initialize arch keyring in archlinux arm container (975cb84)

## [0.33.3] - 2026-04-08

### Fixed
- fix(release): archive fedora sources from workspace instead of git (d845ac9)

## [0.33.2] - 2026-04-08

### Changed
- ci(release): separate workflow concurrency for linux package builds (9cd02c8)

## [0.33.1] - 2026-04-08

### Changed
- build(fedora): add matrix rpm release workflow (afef77c)
- build(archlinux): add srcinfo for aur compatibility (4c0590c)
- build(archlinux): add dedicated pkgbuild release workflow (5dd0037)

## [0.33.0] - 2026-04-03

### Added
- feat(history): move note history entry to the right pane (e506a41)
- feat(history): add local note versioning and restore flow (2988d68)

### Fixed
- fix(editor): restore ui button sizing for favorite control (f4337bb)
- fix(editor): enlarge favorite button icon in right pane (93185c0)
- fix(history): refine note history modal sizing and layout (9771ca5)

## [0.32.2] - 2026-04-02

### Fixed
- fix(csp): preserve inline preview policy in tauri build (3332bc3)
- fix(preview): add csp to html preview iframe (2b618af)
- fix(preview): add csp for srcdoc previews (12d2bba)

## [0.32.1] - 2026-04-02

### Fixed
- fix(file-inspector): relax csp and restore inline previews (adaa6cf)

## [0.32.0] - 2026-04-02

### Fixed
- fix(file-inspector): externalize preview assets to satisfy csp (3e223a6)

## [0.31.0] - 2026-04-02

### Fixed
- fix(file-inspector): allow data iframe previews in production csp (5fdcef4)

## [0.30.0] - 2026-04-02

### Fixed
- fix(file-inspector): avoid srcdoc csp issues in html previews (cfc3e8a)

## [0.29.0] - 2026-04-02

### Added
- feat(preview): add spreadsheet preview for xlsx and ods (60f9bfc)

### Fixed
- fix(build): remove invalid deep selectors from vue css (fdd3b0f)

## [0.28.0] - 2026-04-01

### Added
- feat(file-inspector): preview supported files with pandoc (038f5d1)
- feat(file-inspector): load pdf previews via data url (0f70929)
- feat(shell): make non-markdown files first-class tabs (9a4c3b6)
- feat(explorer): open non markdown files in tab (8ea9a71)

### Changed
- style(file-inspector): strengthen pandoc preview text color (7a603aa)
- style(file-inspector): remove top padding from pandoc preview (9480c9e)
- style(file-inspector): fine-tune pandoc text scale (4ec195e)
- style(file-inspector): reduce pandoc preview typography (cf6222a)
- style(file-inspector): increase pandoc left inset and remove quote bars (d0f4119)
- style(file-inspector): tighten pandoc title spacing (bc5ff30)
- style(file-inspector): tighten pandoc preview typography and spacing (7b1f99d)
- style(file-inspector): inherit app theme in pandoc previews (58b748a)
- style(file-inspector): match pandoc preview to markdown editor typography (6691a17)
- style(file-inspector): add a polished unsupported-format placeholder (f57c389)
- style(file-inspector): flatten inspector chrome (cbf8712)
- test(app): fix favorites preflight regression (4fab07f)
- style(file-inspector): remove redundant metadata panel (358dae3)

### Fixed
- fix(pandoc): unwrap spurious blockquotes in list items (9df8c58)
- fix(file-inspector): remove filename title from pandoc preview (3e113fe)
- fix(file-inspector): block mod-w inside pandoc preview (3624e84)
- fix(docx): emit real Word lists for markdown items (186717e)

## [0.27.0] - 2026-04-01

### Added
- feat(editor): add edit button to embedded note preview (5cad82a)
- feat(editor): extract selection into embedded note (5c3a971)

### Changed
- style(editor): show embed actions on hover (0ba9cf5)
- refactor(editor): extract embedded note actions (4179d43)
- docs(readme): document word export template behavior (a7f48c4)

## [0.26.0] - 2026-03-30

### Changed
- docs(readme): add CI license and release badges (b6e1e21)
- merge: close vite pr 58 (a30b229)
- merge: close comrak pr 65 (1190016)
- merge: close mermaid-rs-renderer pr 63 (587a2b7)
- merge: close zip pr 59 (0a1f5dc)
- Merge pull request #61 from jbl2024/dependabot/npm_and_yarn/tiptap/extension-code-block-3.21.0 (8c7df6f)
- Merge pull request #60 from jbl2024/dependabot/npm_and_yarn/tiptap/extension-underline-3.21.0 (0985a35)
- Merge pull request #64 from jbl2024/dependabot/npm_and_yarn/tiptap/extension-placeholder-3.21.0 (720b5ad)
- chore(deps-dev): bump vite from 8.0.2 to 8.0.3 (9f0a6ef)
- merge: close vitest pr 62 (573bfe3)
- chore(deps): bump comrak from 0.50.0 to 0.51.0 in /src-tauri (a931a26)
- chore(deps): bump @tiptap/extension-placeholder from 3.20.4 to 3.21.0 (26205f6)
- chore(deps): bump mermaid-rs-renderer in /src-tauri (9718005)
- chore(deps-dev): bump vitest from 2.1.9 to 4.1.2 (78c5bc1)
- chore(deps): bump @tiptap/extension-code-block from 3.20.4 to 3.21.0 (e983e7a)
- chore(deps): bump @tiptap/extension-underline from 3.20.1 to 3.21.0 (92f3fa5)
- chore(deps): bump zip from 2.4.2 to 8.4.0 in /src-tauri (2446b20)

### Fixed
- fix(test): stabilize html node view integration (f477e69)
- fix(test): satisfy vitest 4 mock typings (12d0f45)
- fix(test): make vitest 4 upgrade pass (02554ef)
- fix(second-brain): normalize citations on windows paths (2ff32f6)
- fix(windows): normalize path helpers for device-prefixed paths (b0b9911)
- fix(second-brain): normalize windows device paths in mentions (5fd140a)

## [0.25.1] - 2026-03-27

### Fixed
- fix(settings): require explicit custom llm provider (8d713ab)

## [0.25.0] - 2026-03-26

### Added
- feat(alter-exploration): add mode-to-format defaults and help text (03f5b41)
- feat(alters): add structured exploration roundtable (e67b900)
- feat(shell): add workspace spellcheck dictionary modal (f304f8e)
- feat(shell): add workspace spellcheck dictionary modal (9ee2ef1)
- feat(shell): add global spellcheck toggle to status bar (5cf36f3)
- feat(editor): add global spellcheck toggle preference (f10c4e9)
- feat(editor): add frontend spellcheck with nspell (dd0c1ff)

### Changed
- style(alter-exploration): soften reader to composer transition (c160389)
- style(alter-exploration): refine reader navigation pills (e0bbd0b)
- refactor(alter-exploration): turn exploration into a focused reader (c9f1ff2)
- refactor(app-shell): centralize surface icon mapping (c7d9219)
- refactor(workspace): improve composer action button (4989540)
- refactor(alter-exploration): match second brain session toolbar (7d83a26)
- style(shell): remove spellcheck status pulse (84c30d4)
- perf(editor): warm up spellcheck dictionaries on app boot (918f51f)

### Fixed
- fix(alter-exploration): remove redundant composer header copy (156f5be)
- fix(alter-exploration): replace reset button with icon-only new exploration (825880e)
- fix(alter-exploration): route notifications through global toast (1904da0)
- fix(alter-exploration): apply markdown table styles without scoped css (f48f1b2)
- fix(alter-exploration): render markdown results and synthesis (4e4325c)
- fix(alter-exploration): inject source notes into prompts (e14e96c)
- fix(alter-exploration): align theme tokens with second brain (ccbd2e6)
- fix(alter-exploration): inline prompt action button like second brain (9dafa9b)
- fix(alter-exploration): match second brain border styling (3cd6e48)
- fix(alter-exploration): match second brain echoes behavior (4e5af34)
- fix(alters): add header divider to wizard modal (121f42e)
- fix(alters): reorder wizard footer actions (88a1035)
- fix(alters): match wizard modal background to index modal (27e7829)
- fix(alters): tighten wizard intro typography (ce2a5d5)
- fix(alters): improve wizard footer button spacing (61a8d89)
- fix(second-brain): portal alter dropdown to avoid layout shift (7bea7fa)
- fix(second-brain): keep header on one line (132964f)
- fix(second-brain): autosize composer textarea (04b4686)

## [0.24.0] - 2026-03-25

### Changed
- docs(architecture): clarify ownership and module purpose (baac0fb)
- refactor(app): extract settings workflow from root shell (491d2bb)
- refactor(app): extract note persistence workflow from root shell (286b070)
- test(second-brain): cover extracted session and stream workflows (7b60ce6)
- docs(second-brain): add module and function docs (5dc8c46)
- refactor(second-brain): split stream runtime from composer workflow (12da6f0)
- docs(start-here): reflect second brain workflow split (2e71a20)
- refactor(second-brain): split session and conversation workflows (76cf2ed)
- refactor(second-brain): move view orchestration into domain composable (e881387)

## [0.23.3] - 2026-03-25

### Fixed
- fix(editor): keep tab on headings from escaping to gutter (56848a6)

## [0.23.2] - 2026-03-25

### Changed
- Merge pull request #53 from jbl2024/dependabot/cargo/src-tauri/sqlite-vec-0.1.7 (64c3cd7)
- chore(deps): bump sqlite-vec from 0.1.6 to 0.1.7 in /src-tauri (78452ee)
- Merge pull request #50 from jbl2024/dependabot/cargo/src-tauri/rusqlite-0.39.0 (91a1c1b)
- Merge pull request #55 from jbl2024/dependabot/cargo/src-tauri/fastembed-5.13.0 (1124d17)
- Merge pull request #57 from jbl2024/dependabot/npm_and_yarn/floating-ui/vue-1.1.11 (f40e74a)
- Merge pull request #56 from jbl2024/dependabot/npm_and_yarn/tiptap/extension-placeholder-3.20.4 (407c8f4)
- Merge pull request #52 from jbl2024/dependabot/npm_and_yarn/tiptap/extension-code-block-lowlight-3.20.4 (3195fe5)
- Merge pull request #51 from jbl2024/dependabot/npm_and_yarn/vite-8.0.1 (30a2ad7)
- test(editor): stabilize HtmlNodeView integration wait (2d4dc04)
- test(editor): stabilize HtmlNodeView integration wait (23d3ad5)
- test(editor): stabilize HtmlNodeView integration wait (9bda8dd)
- chore(release): prepare v0.23.1 (2e25417)
- chore(logging): remove workspace and docx debug traces (951ea8c)
- refactor(docx): group export modules under dedicated namespace (d5a67da)
- refactor(docx): split default and template style handling (c0d830e)
- chore(deps-dev): bump vite from 7.3.1 to 8.0.1 (ccf4263)
- chore(deps): bump @floating-ui/vue from 1.1.10 to 1.1.11 (178e86a)
- chore(deps): bump rusqlite from 0.38.0 to 0.39.0 in /src-tauri (80c94f9)
- chore(deps): bump fastembed from 5.12.1 to 5.13.0 in /src-tauri (89c770e)
- chore(deps): bump @tiptap/extension-placeholder from 3.20.1 to 3.20.4 (1112e50)
- chore(deps): bump @tiptap/extension-code-block-lowlight (c80516b)

### Fixed
- fix(editor-sync): remove unused internal write fields (2c3e7ad)
- fix(editor): auto-open mermaid block editor on insertion (e33db80)
- fix(docx): render headings through DOCX styles only (1052be3)
- fix(docx): prefer localized heading styles and support h4-h6 (bbbf34d)

## [0.23.1] - 2026-03-24

### Changed
- chore(logging): remove workspace and docx debug traces (951ea8c)
- refactor(docx): group export modules under dedicated namespace (d5a67da)
- refactor(docx): split default and template style handling (c0d830e)

### Fixed
- fix(editor): auto-open mermaid block editor on insertion (e33db80)
- fix(docx): render headings through DOCX styles only (1052be3)
- fix(docx): prefer localized heading styles and support h4-h6 (bbbf34d)

## [0.23.0] - 2026-03-23

### Added
- feat(export): compact docx table layout (0b1ba85)
- feat(export): support markdown callouts in docx (917cca5)
- feat(export): convert markdown to docx in rust (5a3b4ad)

## [0.22.9] - 2026-03-23

### Fixed
- fix(editor): tolerate simplified ProseMirror selection mocks (70ec82d)

## [0.22.8] - 2026-03-23

### Fixed
- fix(editor): suppress gutter flashes during list edits (6d53f20)
- fix(editor): slow gutter reappearance after typing (61e6fb6)
- fix(editor): target list blocks in gutter selection (a98cc26)
- fix(editor): hide gutter controls while typing (1eee9c9)

## [0.22.7] - 2026-03-22

### Fixed
- fix(editor): fade gutter block controls when idle (8a01c6b)

## [0.22.6] - 2026-03-22

### Changed
- test(editor): isolate DOM stubs in gutter regression test (5242abf)

## [0.22.5] - 2026-03-22

### Added
- feat(editor): show block structure labels in gutter (0d7e66d)

### Changed
- test(echoes): fix build compatibility for integration test (da490e1)
- test(echoes): cover refresh after index rebuild (5c050b2)

### Fixed
- fix(editor): refresh gutter label on heading level changes (958601d)
- fix(echoes): refresh suggestions after indexing completes (b1c2e1a)
- fix(index): prevent derived view refresh from hanging (36cd8d0)

## [0.22.4] - 2026-03-22

### Added
- feat(editor): add property autocomplete to structured fields (e9b6363)
- feat(editor): add llm-powered auto properties generation (f664ae9)

### Fixed
- fix(search): restore autocomplete for all property keys (e6ddc41)

## [0.22.3] - 2026-03-22

### Fixed
- fix(search): guard autocomplete by property type and backend availability (c3bc5a8)

## [0.22.2] - 2026-03-22

### Added
- feat(search): add property-aware autocomplete and quick filters (b3e8390)

### Fixed
- fix(search): only open autocomplete for list-like properties (5752256)

## [0.22.1] - 2026-03-22

### Added
- feat(editor): add autocomplete for list and tags properties (f3f6df4)

### Changed
- chore(css): line-clamp (7e67de4)
-  filter themes from picker query (b4d4af0)

### Fixed
- fix(editor): sort property add menu alphabetically (80d76b7)
- fix(editor): refresh autocomplete suggestions on note load (dc59b0e)
- fix(editor): reuse filterable dropdown for property autocomplete (c384170)
- fix(editor): simplify frontmatter quick-add presets (fd1e76e)

## [0.22.0] - 2026-03-22

### Added
- feat(echoes): add pastel reindex affordance (2e664b1)
- feat(alters): add new managerial and analytical lenses (b755bcf)
- feat(alters): add temperature slider and neutral default (adfed2e)

### Changed
- test: fix preflight type errors in coverage fixtures (cb5f66b)
- test(coverage): add orchestration tests for editor grid and second brain state (784b0ff)
- test(coverage): add front and back coverage targets (bfaa86d)
- refactor(ui): simplify menu icons and add semantic tones (132b84d)
- test(app): simplify shell contract assertions (0db6ad4)
- refactor(app): extract shell presentation surfaces from App.vue (28fd3e4)
- test(vitest): polyfill storage globals for jsdom suite (91b9b88)
- refactor(app): extract shell helper modules from App.vue (cb5b222)
- refactor(app): extract pane runtime shell glue (fdc04fe)
- refactor(app): extract constituted-context shell actions (04fdd61)
- refactor(app): extract shell chrome runtime from App.vue (6c6b137)
- refactor(app): extract shell runtime lifecycle composable (54bb67d)
- efactor(app): extract workspace entry routing bridge (0688e88)
- refactor(app): extract shell entrypoint bridge from App.vue (5e6f74d)
- refactor(app): move launchpad routing out of App.vue (2d51fcb)
- refactor(app): extract command palette catalog from App.vue (c945bd1)
- refactor(app): split workspace fs sync from lifecycle (409461d)
- refactor(app): extract workspace setup wizard workflow (5ad96f2)
- refactor(app): extract shell view models and add guardrails (8398f30)
- docs: add system flow maps to maintainer guide (e581efa)
- docs: improve maintainer onboarding guide (f4efd65)
- docs: add maintainer start here guide (971d70a)
- refactor(app-shell): extract quick-open and theme picker interactions (2bbbeed)
- refactor(app-shell): move history ui click routing into composable (cb9c218)
- refactor(app-shell): extract navigation history helpers (fc68e17)
- refactor(app-shell): extract open flow from App.vue (184f233)
- refactor(app-shell): extract shell persistence and presentation helpers (0b42ab5)
- chore(vscode): add node modules to ignore (f916586)
- chore(vscode): disable watchters & co (ebe19d8)

### Fixed
- fix(shell): reduce splitter width (3502bd3)
- fix(index-modal): prefer rebuild run for last run card (a50addd)
- fix(test): add index overview stats mocks (a02a805)
- fix(index): refine index overview telemetry (a207d2f)
- fix(index-modal): new ui + better kpi (cd6ba15)
- fix(shell): restore status bar to bottom of layout (2bdf0fc)
- fix(shell): validate command palette enter against visible grouped actions (c182c41)
- fix(trace): add fine-grained note-open spans (a1c8dfd)

## [0.21.7] - 2026-03-20

### Changed
- test(app): align shortcuts modal width contract (3a0f358)

### Fixed
- fix(app): compact the shortcuts modal layout (0a9285a)

## [0.21.6] - 2026-03-19

### Fixed
- fix(editor): align collapsed properties row height (d69236e)

## [0.21.5] - 2026-03-19

### Changed
- ci(workflow): split frontend and backend validation jobs (e1500e7)
- docs(testing): add unit and integration test guide (43b37c9)

### Fixed
- fix(second-brain): use marked for preview rendering (#49) (1b125f4)
- fix(second-brain): pause stream autoscroll on manual scroll (#48) (079dba3)
- fix(second-brain): restore persisted session when opening pane (#46) (95644c3)

## [0.21.4] - 2026-03-19

### Added
- feat(palette): group actions by family (#45) (eb0beea)
- feat(alters): store workspace alters as JSON files (#30) (#43) (c069760)

### Changed
- refactor(frontmatter): share envelope parsing across domains (7705f21)
- docs(github): add issue templates for bugs and feature requests (40e53cc)
- refactor(alter): replace json alter presets with markdown files (92755c2)

### Fixed
- fix(workspace): refresh caches after saving new notes (#44) (1a408de)

## [0.21.3] - 2026-03-16

### Fixed
- fix(alters): add blind_spots and system_hints fields to edit wizard (661eb9b)

## [0.21.2] - 2026-03-16

### Fixed
- fix(second-brain): log LLM transport failures and preserve IPC error messages (5b15bc0)

## [0.21.1] - 2026-03-15

### Fixed
- fix(editor): ignore delayed duplicate watcher versions while dirty (163125a)

## [0.21.0] - 2026-03-15

### Added
- feat(second-brain): add table support to markdown renderer (efdb3cb)
- feat(alters): add starter library dropdown to quick start prompt (1741a96)
- feat(alters): add workspace alters domain and second brain integration (611d57b)

### Changed
- style(alter): decrease font size for alter cards (98c4da9)
- refactor(alters): remove unused color field from alter wizard (7458fdd)
- refactor(alters): split hero into identity-actions row and full-width metadata row (adfd0df)
- refactor(alters): remove global badge visibility from manager header (9d9532e)
- refactor(alters): rebuild manager as compact semantic master-detail view (f309f6d)
- refactor(alters): move compiled prompt into dedicated modal (880bb1f)
- refactor(alters): move compiled prompt into full-width inspector panel (8dfbc17)
- style(alters): reduce typography scale and enable pane scrolling (4e1f3b9)
- style(alters): compact manager layout and action density (1cf3929)
- ci: add pull request validation workflow (94f98c9)
- test(theme): align style contract tests with current token sources (664023f)
- chore(deps): absorb rust dependabot updates (05f0ecc)
- chore(deps): absorb tiptap dependabot updates (0fcc807)

### Fixed
- fix(ui): make modal shell consistently close on escape (dd61356)

## [0.20.0] - 2026-03-15

### Added
- feat(editor): add versioned filesystem sync and conflict handling (c762bd6)
- feat(workspace): handle post-move link and echoes refresh effects (1e51026)
- feat(explorer): add native drag and drop moves (d5b2287)

### Changed
- test(editor): harden filesystem sync edge case coverage (37e0996)
- perf(workspace): split immediate path updates from deferred mutation sync (4afacac)
- refactor(workspace): make renames update links automatically (ebe467e)

### Fixed
- fix(editor): move code block controls into hover overlay (bb50702)
- fix(editor): support Linux Shift+Tab for heading promotion (e88757a)
- fix(editor): close html source mode when focus leaves it (cc8849e)
- fix(editor): stabilize html block autofocus after insertion (df217f7)
- fix(editor): place html caret inside template and shrink initial editor height (c46987a)
- fix(editor): open html source on modifier click (89c26bd)
- fix(editor): auto-open html blocks for editing on insert (79585cb)
- fix(editor): keep empty html blocks large enough to edit (8d577c9)
- fix(editor): keep renamed title sessions visible during path transitions (82bb728)

## [0.19.5] - 2026-03-14

### Added
- feat(explorer): add debounced fuzzy tree filter (4b58b93)

### Changed
- refactor(editor): move property inputs out of explorer domain (2127c0b)
- refactor(explorer): split tree workflows into focused composables (0926648)

### Fixed
- fix(scroll): prevent workspace overscroll from shifting content (54ce6a9)
- fix(explorer): preserve file target on row context menu (42e1485)

## [0.19.4] - 2026-03-13

### Changed
- perf(echoes): use filename stems for suggestion titles (6ed49e7)
- perf(echoes): defer title reads and log stage timings (58592e4)

### Fixed
- fix(tauri): run echoes pack computation off the IPC thread (e063aac)

## [0.19.3] - 2026-03-13

### Fixed
- fix(build): restore TypeScript compatibility for index diagnostics (751a81b)

## [0.19.2] - 2026-03-13

### Changed
- test(editor): document and expand block conversion edge cases (adf6e91)

### Fixed
- fix(indexing): add semantic refresh diagnostics and live progress UI (8abeb23)

## [0.19.1] - 2026-03-13

### Added
- feat(editor): add all echoes suggestions from count chip (35e56ae)

### Changed
- style(editor): shorten note context heading (bd854b5)
- style(editor): soften echoes in-context state (774c704)
- style(editor): tighten context actions and echoes spacing (d6c59de)
- refactor(editor): restyle echoes panel to match grouped card layout (c915368)

### Fixed
- fix(editor): open echoes notes on card click (1f4a2c0)
- fix(open): defer echoes loading until note open completes (439391c)
- fix(editor): separate note context from pinned context (377e8ed)

## [0.19.0] - 2026-03-12

### Added
- feat(cosmos): add context action and right-pane note shortcut (e624f3c)
- feat(editor): add constituted context workflow to right pane (ceef39f)
- feat(debug): add end-to-end note open tracing (0519b84)

### Changed
- refactor(echoes): make card body add context and title open note (01d8eb9)
- style(editor): left-align right-pane context items (6412749)
- refactor(echoes): compact suggestion cards in right pane (9786a7f)

### Fixed
- fix(editor): left-align context note button content (c431b90)
- fix(debug): make open trace console output scan-friendly (511bcdd)
- fix(opening): stop scanning the whole vault for active note side panels (4bb885e)

## [0.18.3] - 2026-03-12

### Added
- feat(second-brain): add markdown conversation copy action (438e61c)

### Changed
- style(second-brain): use icon button for conversation copy (4effd3c)

## [0.18.2] - 2026-03-12

### Fixed
- fix(editor): cancel in-flight loads on runtime unmount (6346023)

## [0.18.1] - 2026-03-12

### Added
- feat(theme): add xcode light and dark themes (15fbfb1)

## [0.18.0] - 2026-03-12

### Added
- feat(theme): add atelier-inspired light theme variants (582650b)
- feat(theme): add acier sable rose and midnight rail themes (53fb6fa)
- feat(theme): add live preview to theme picker (36fd742)
- feat(theme): add named themes with picker modal and palette actions (834db7d)
- feat(app): add mixed quick open browse state (0e231ee)

## [0.17.1] - 2026-03-12

### Changed
- test(app): harden shell flow integration coverage (454c8b9)
- docs(app): add targeted structure comments to App shell composer (b23b2d2)

### Fixed
- fix(editor): avoid zero-height autosize in quote and callout blocks (c977d3e)

## [0.17.0] - 2026-03-12

### Changed
- Merge pull request #20 from jbl2024/codex/review-rfd-017-pr9 (b0cd5ab)
- chore(deps): upgrade rfd to v0.17 (ecbbfdf)
- Merge pull request #19 from jbl2024/codex/review-notify-8-pr12 (2640a7f)
- chore(deps): upgrade notify to v8 (13e9384)
- Merge pull request #18 from jbl2024/codex/review-thiserror-2-pr14 (e39b312)
- chore(deps): upgrade thiserror to v2 (c50a8c1)
- Merge pull request #17 from jbl2024/codex/review-vite-7-pr13 (f51349d)
- chore(build): upgrade vite to v7 (feadddf)
- Merge pull request #16 from jbl2024/codex/group-github-actions-bumps (3e72dc6)
- chore(ci): group GitHub Actions major upgrades (a7e811a)
- chore(deps): apply safe dependabot updates from open github prs (769e7a4)
- Merge pull request #1 from jbl2024/dependabot/github_actions/actions/cache-5 (789d8bc)
- docs(agents): codify engineering philosophy documentation and testing standards (379cf98)
- refactor(app): extract shell workspace entry flows from App (c0a9642)
- refactor(app): extract shell modal orchestration from App (ec9d784)
- refactor(app): extract shell workspace lifecycle from App (edb6827)
- refactor(app): extract reusable shell commands from App (f552fcf)
- refactor(app): extract shell keyboard controller from App (8d56a2f)
- refactor(app): extract shell search launchpad and history UI from App (4ad2df2)
- chore(deps): bump actions/cache from 4 to 5 (c240815)

### Fixed
- fix(editor): remove drag handle vertical offset (b0a4a5c)
- fix(editor): align drag handle grip icon (4e13dad)
- fix(editor): scope heavy render waits to current document (b3784e0)
- fix(editor): intercept internal anchor clicks before browser navigation (9385853)
- fix(app): avoid blocking workspace file preload on note open (5834b10)

## [0.16.9] - 2026-03-11

### Added
- feat(about): enrich modal with support metadata and quick links (fe919c8)

### Changed
- ocs(editor): document release csp and wikilink list edge case (be28452)

## [0.16.8] - 2026-03-11

### Fixed
- fix(editor): split list items correctly from selected terminal wikilinks (01184d0)

## [0.16.7] - 2026-03-11

### Added
- feat(app): add about modal to global overflow menu (3764a58)

## [0.16.6] - 2026-03-11

### Changed
- chore(tauri): add generated linux capability schema (4b7f8b2)

### Fixed
- fix(dev): sanitize snap GTK environment for tauri launches (342fa16)

## [0.16.5] - 2026-03-11

### Added
- feat(launchpad): animate recent-notes segmented control (d39e1c3)

### Changed
- refactor(theme): split fonts and theme tokens from tailwind entry (ec2f7bc)
- refactor(theme): normalize semantic tokens across shell and panels (07353b4)

### Fixed
- fix(launchpad): align animated recent-notes segmented control (8aa55b6)
- fix(launchpad): remove card and row borders from recent sections (9893c20)

## [0.16.4] - 2026-03-11

### Fixed
- fix(fs): hide dotfiles from explorer and watcher (be370c6)
- fix(workspace): dedupe unicode paths during workspace scan (55ba4b0)
- fix(watcher): ignore stale startup modify events (5e5110e)

## [0.16.3] - 2026-03-10

### Changed
- refactor(editor): make first-content focus path synchronous (701e140)

### Fixed
- fix(editor): add runtime API for first content block focus (75f38fc)
- fix(indexing): defer derived view refresh during note open (99809f0)
- fix(editor): preserve list enter behavior for selected wikilinks (c28d9da)
- fix(mermaid): inline svg presentation attributes for csp-safe rendering (2da9626)

## [0.16.2] - 2026-03-10

### Added
- feat(mermaid): add zoom modal and svg/png export (d44a0ae)
- feat(editor): add top-level table of contents slash command (9d5dcbf)
- feat(launchpad): add viewed and updated recent note tabs (9151581)
- feat(editor): generate toc entries as anchor links (45b5dc1)

### Changed
- chore(mermaid): remove png export action from preview dialog (3d2e670)
- refactor(editor): harden markdown list parsing and round-trip stability (a74a825)

### Fixed
- fix(mermaid): serialize rendered svg for export (3024c20)
- fix(mermaid): harden png export rasterization (acf9812)
- fix(editor): keep enter inside code blocks (713dc5a)

## [0.16.1] - 2026-03-10

### Fixed
- fix(quick-open): ignore accents in file search (2123e1c)

## [0.16.0] - 2026-03-09

### Added
- feat(debug): instrument note open performance traces (940a272)
- feat(editor): support internal anchor links in tiptap (a269bdf)

### Changed
- style(rust): format src-tauri crate with cargo fmt (605c215)
- refactor(backend): split tauri lib.rs into focused index modules (711ddee)
- refactor(second-brain): split monolithic backend module and stabilize rust tests (0cd1001)
- docs(editor): add runtime refactor backlog (cde699d)
- refactor(editor): group chrome runtime public api (781fe70)
- refactor(editor): simplify document runtime internals (4a74446)
- refactor(editor): simplify interaction runtime internals (3a1de3d)
- refactor(editor): simplify chrome runtime internals (6263363)
- refactor(editor): simplify runtime port contracts (106b01e)
- refactor(editor): split EditorView orchestration into runtimes (68dcc92)
- refactor(app): simplify second brain bridge ports (e1ba2d7)
- refactor(app): simplify quick open ports (874c432)
- refactor(app): simplify indexing controller ports (d442a6c)
- refactor(app): simplify workspace controller ports (3289b3d)
- refactor(app): simplify navigation controller ports (8cb6529)

### Fixed
- fix(indexing): batch semantic note embeddings in groups of 8 (29b36d9)
- fix(mermaid): wait for fonts before rendering diagrams (835442e)
- fix(mermaid): use explicit theme colors for cross-platform rendering (d072f14)
- fix(app): avoid scroll jump after rename link prompt (e561786)
- fix(editor): reset title field when switching tabs (5f68b30)
- fix(editor): preserve caret while editing note titles (98b62d5)
- fix(editor): cancel deferred chrome listeners on unmount (948e901)

## [0.15.1] - 2026-03-08

### Changed
- docs(readme): document macOS quarantine workaround (20516b0)
- chore(ci): add dependabot configuration (21e10cc)

## [0.15.0] - 2026-03-08

### Added
- feat(favorites): add file-backed favorites sidebar and orphan cleanup (5755407)

### Changed
- refactor(favorites): align panel styling with explorer and add filter input (f0d3198)
- style(editor): update line height (033446e)
- docs(ui): add inline source docs for non-obvious shared components (3609dea)
- docs(ui): add practical usage examples for shared design system components (fb7ae87)
- refactor(modal): make shared modal shell body scrollable (8b1c9a5)
- refactor(ui): add UiSelect sizing and use compact selects in settings (4cfb7d3)
- refactor(settings): use compact inputs and remove inner settings panel (c999206)
- refactor(toolbar): strengthen interaction states and use heroicon for pane menu (4604566)
- refactor(ui): roll out shared design system primitives and patterns (c980d4e)

### Fixed
- fix(toolbar): close multi-pane dropdown on outside click (70a9ed6)

## [0.14.5] - 2026-03-08

### Fixed
- fix(pulse): remove unused panel source summary (54b85fd)

## [0.14.4] - 2026-03-08

### Added
- feat(pulse): redesign editor pulse flow with preview-first UX (7d08144)

### Changed
- style(editor): strengthen visible properties hint when populated (31dcf68)
- refactor(editor): move title and properties out of tiptap body (5a44649)
- refactor(editor): inline properties panel into editor flow (79d63e0)
- docs(readme): rewrite README with current features and dev setup (eeb01ab)

### Fixed
- fix(app): prevent editor scroll jump when closing quick open (73a761a)
- fix(navigation): use Alt+Arrow history shortcuts on non-macOS (a047dbf)

## [0.14.3] - 2026-03-07

### Changed
- refactor(second-brain): remove implicit session resume on pane open (79d715d)

## [0.14.2] - 2026-03-07

### Fixed
- fix(explorer): smooth-scroll only when revealing hidden files (4775ee6)
- fix(explorer): avoid scrolling visible active files (566e50c)

## [0.14.1] - 2026-03-07

### Added
- feat(editor): add inline markdown find toolbar (1bf7ece)
- feat(editor): add tab shortcuts to adjust heading levels (fdb55f5)

## [0.14.0] - 2026-03-07

### Changed
- refactor(structure): finish shared and app file organization (836abd5)
- refactor(structure): move pulse into a dedicated domain (e538cbf)
- refactor(frontend): organize src by app, domains, and shared layers (de1ea78)
- refactor(frontend): reorganize shared api and feature domains (6e8fe57)
- refactor(frontend): remove deprecated api facade (69f8604)
- refactor(frontend): unify workspace paths and split ipc modules (f8c59a0)

### Fixed
- fix(ci): prefetch and cache tauri appimage bundler tools (1a8eddd)
- fix(pulse): align panel controls with cosmos styles (595ad9a)

## [0.13.0] - 2026-03-07

### Added
- feat(shell): redesign startup splash with tomosona loading console (ab9da38)
- feat(pulse): add streamed transformation workflows across editor, second brain, and cosmos (141c67c)

### Changed
- chore(release): update splash version during prepare-version (c2311e3)
- refactor(pulse): unify action menus with shared filterable dropdowns (181ede5)
- refactor(editor): use theme token for editor body text color (0927cb5)
- style(cosmos): tighten pulse card to match sidebar density (1b71d9f)
- refactor(editor): remove pulse note button from editor chrome (2d129e4)
- style(pulse): strengthen panel border and shadow separation (901723e)
- refactor(pulse): replace draft handoff with second-brain prompt presets (a259245)

### Fixed
- fix(second-brain): hydrate initial pulse prompt on mount (fa770ad)
- fix(style): dark text in light mode (69ed688)
- fix(editor): scope pulse to selection and anchor panel to viewport (44eb1c3)
- fix(second-brain): remove redundant pulse preset feedback (888a84b)

## [0.12.1] - 2026-03-07

### Added
- feat(ux): add launchpad empty states and workspace setup wizard (2b42419)

### Changed
- refactor(shortcuts): widen modal and tighten shortcut section layout (0c9851f)
- test(home): update no-workspace launchpad assertion after redesign (4133cb6)
- refactor(home): redesign launchpad as a compact tabular workspace view (35c6042)
- refactor(editor): reuse filterable dropdown for slash menu UX (824db55)
- refactor(theme): prepare token-based theme system for custom themes (72b0a8e)

### Fixed
- fix(editor): autofocus new quote blocks after insertion (93f79e4)
- fix(editor): focus quote textarea and restore visible caret on insert (1ea612f)
- fix(properties): support inline filterable dropdown menus (a28f4fa)

## [0.12.0] - 2026-03-06

### Added
- feat(toolbar): regroup topbar navigation and add command trigger (f4eedd1)
- feat(second-brain): open notes from chat in the other pane when available (49080c2)
- feat(second-brain): toggle echoes suggestions from context chips (e26efc3)

### Changed
- refactor(theme): finalize token-based dark mode cleanup (6cf5c15)
- refactor(theme): use semantic design tokens for light and dark modes (93e1247)
- refactor(app): move component-owned shell styles out of App.vue (587f53e)
- refactor(app): extract remaining shell document helpers (e96a688)
- refactor(app): extract second brain bridge from app shell (3eef76a)
- refactor(app): extract modal controller from app shell (abe151a)
- refactor(app): extract workspace entry modals from app shell (85d0e4b)
- refactor(app): extract sidebar surface from app shell (9f06653)
- refactor(app): extract topbar and workspace overflow components (e7dcb39)
- refactor(app): extract navigation controller from app shell (26a1a4f)
- refactor(app): extract workspace controller from app shell (d7bd7f9)
- docs(app): add tsdoc to extracted composables and shell helpers (e5f57fc)
- refactor(app): extract indexing controller from App shell (ccc33e4)
- refactor(app): extract shell modals panels and shared app helpers (8880065)
- refactor(second-brain): show only parent path in echoes suggestions (72d3c58)
- refactor(second-brain): make context chips the only echoes toggle (8b1d005)

### Fixed
- fix(theme): give shell splitters a solid themed background (130dee8)
- fix(macos): reposition native traffic lights in overlay titlebar (17f0d10)
- fix(panes): restore multi-pane dropdown menu styling (047d28d)
- fix(style): top toolbar position on mac (c266a94)
- fix(app): restore top toolbar to root shell layout (ec60961)
- fix(panes): keep second brain mounted across tab switches (b6ad36e)
- fix(second-brain): canonicalize echoes suggestion identity before deduping (086b488)

## [0.11.1] - 2026-03-06

### Changed
- chore(ci): add npm retry settings to release workflow (f6f0b7a)

## [0.11.0] - 2026-03-06

### Added
- feat(echoes): add modular contextual note suggestions to editor and second brain (3537676)

### Changed
- refactor(echoes): polish panel UX and collapse raw link sections (ad760ed)
- docs(design): add Echoes product specification (dcde3c4)

### Fixed
- fix(right-pane): align collapsible chevrons on the right (666b171)

## [0.10.14] - 2026-03-05

### Fixed
- fix(shortcuts): always intercept mod+w to close tab instead of native window close (081ee79)

## [0.10.13] - 2026-03-05

### Added
- feat(second-brain): add server-side stream cancellation from stop button (30e3c7d)
- feat(second-brain): auto-scroll discussion to bottom after sending messages (00354d2)
- feat(second-brain): add cmd/ctrl+enter shortcut to send composer message (2ae46a7)
- feat(settings): add codex model discovery in llm settings (28721a9)
- feat(second-brain): add openai-codex provider with CLI OAuth and settings preset (0005344)

### Changed
- refactor(settings): extract SettingsModal component and keep codex model UX (db5f358)
- style(settings): redesign modal UX with grouped model controls and clear primary actions (74aaced)
- chore(codex): remove raw discovery logging and keep manual model entry (8cb5176)

### Fixed
- fix(release): sync package-lock.json version in prepare-version script (bf425a8)

## [0.10.12] - 2026-03-05

### Fixed
- fix(semantic): avoid JSON query vector parsing in semantic edge rebuild (787bfba)

## [0.10.11] - 2026-03-05

### Changed
- docs(adr): define file-backed second brain sessions with sqlite as disposable cache (81b4a86)

### Fixed
- fix(editor): restore cmd/ctrl+click navigation for plain ISO date tokens (2c263dc)

## [0.10.10] - 2026-03-04

### Added
- feat(second-brain): use horizontal scrolling chips and simplify nested panel borders (438fd49)

### Changed
- style(second-brain): tighten panel spacing for a denser and cleaner layout (eb1c786)

## [0.10.9] - 2026-03-04

### Fixed
- fix(editor): convert whole parent list to task list and preserve wikilinks (288bd57)

## [0.10.8] - 2026-03-04

### Fixed
- fix(editor): preserve wikilink targets for copy-paste from rendered link selections (2a7e8d1)

## [0.10.7] - 2026-03-04

### Fixed
- fix(editor): resolve clipboard test typing error breaking production build (4463013)
- fix(editor): preserve wikilink targets on copy-paste when clipboard html uses data-target (9b77fc7)

## [0.10.6] - 2026-03-04

### Added
- feat(editor): add rich copy support and inline "Copy as" menu for markdown/html/plain text (2b596ef)
- feat(second-brain): add palette command to append active note context with persistent session selection (18de623)
- feat(table): persist column widths and alignment with compact table layout (0b86b1e)

### Fixed
- fix(tables): normalize partial column widths across tiptap markdown round-trip (13ea7ce)
- fix(table-styles): make paragraph typography inherit compact table sizing (a7fcf90)
- fix(editor): apply shortcut heading quote and wikilink conversion regressions (6d3f43e)
- fix(index): add sqlite-vec runtime probes and harden vec table/upsert diagnostics (3b5c73e)
- fix(semantic): harden vec table creation and switch vec upserts to vec_f32 blobs (0ad107e)

## [0.10.5] - 2026-03-04

### Fixed
- fix(index-ui): auto-refresh backlinks and cosmos after delayed semantic batch (39d7c7b)

## [0.10.4] - 2026-03-04

### Added
- feat(semantic): inject workspace-relative note path into first chunk context (fb72508)

## [0.10.3] - 2026-03-04

### Added
- feat(index): split lexical/semantic indexing with 15s semantic debounce and hash-based chunk reuse (bc0a336)
- feat(editor): add inline toolbar wikilink action for selected text (5ba4900)
- feat(second-brain): add copy feedback state and auto-dismiss toast notifications (87aeb9c)

### Changed
- test(semantic): add edge-case coverage for vec upsert fallback and embedding JSON serialization (2e55db3)
- chore(release): add one-liner command output to prepare-release (805fb23)

### Fixed
- fix(second-brain): keep sessions gear dropdown out of layout flow (a2b9236)
- fix(second-brain): restore markdown list markers and show copy button only on assistant hover (acfb4ec)

## [0.10.2] - 2026-03-04

### Added
- feat(panes): auto-create next pane on tab move and add global/current close-all commands (cdc3050)

## [0.10.1] - 2026-03-03

### Fixed
- fix(second-brain): resolve dropdown typing errors and enforce dark theme styling (99f801e)

## [0.10.0] - 2026-03-03

### Added
- feat(second-brain): send bounded session history and optional context with markdown-only freestyle prompt (2855262)
- feat(second-brain): switch to @-based context and dropdown session UX (f26cc80)
- feat(panes): make cosmos and second-brain pane-native typed surfaces with v2 layout persistence (5879d1f)
- feat(editor): add multi-pane layout with per-pane tabs, commands, toolbar, and session persistence (545aef6)
- feat(wikilinks): auto-add alias when inserting deep path wikilinks (5e2c05f)

### Changed
- refactor(second-brain): switch session controls to gear menu and dedicated plus action (928c9af)
- style(toolbar): remove active highlight for cosmos and second-brain buttons (a7ea0d1)
- style(toolbar): use SparklesIcon for second brain action (694cd44)
- refactor(multi-pane): remove versioned persistence and legacy migration for KISS state hydration (a7a4b92)

### Fixed
- fix(ui): use toolbar cosmos icon in pane tab bar (ac1e0bc)
- fix(ui): replace second brain tab dot icon with sparkles heroicon (0d23e3b)
- fix(second-brain): block new session creation when current session is empty (32abc02)
- fix(cosmos): prevent tiny zoom on reset view by trimming outliers and clamping minimum zoom (e6501b2)
- fix(cosmos): restore locate-selected and reset-view actions in pane-native surfaces (b74cae8)
- fix(style): dark mode opacity (8449580)
- fix(semantic): sanitize non-finite embeddings before sqlite-vec JSON upsert (66a62ca)

## [0.9.4] - 2026-03-02

### Fixed
- fix(semantic): initialize sqlite-vec before DB opens and surface vec upsert SQL errors (c29f1fa)

## [0.9.3] - 2026-03-02

### Changed
- test(settings): fix strict typing for mocked writeAppSettings call payload (c4b47ea)

## [0.9.2] - 2026-03-02

### Added
- feat(settings): add unified LLM/embeddings modal with external embedding provider support (896ea5a)

### Changed
- docs(readme): add marketing copy with feature examples (4e2d52b)

## [0.9.1] - 2026-03-01

### Fixed
- fix(ci): use ubuntu-24.04 for linux-amd64 release build (7536ea9)

## [0.9.0] - 2026-03-01

### Added
- feat(second-brain): add session deletion with confirm modal and polish dark sessions panel UI (cf7f672)
- feat(second-brain): redesign UI around target-note workflow with session tab and persisted linkage (e87460b)
- feat(second-brain): add command palette init flow to generate .tomosona/conf.json for openai/anthropic/custom (ddfc17d)
- feat(second-brain): add modular deliberation view with Tauri session backend, streaming events, and draft publishing workflow (d79147f)

### Changed
- style(second-brain): remove empty composer status row spacing (697cdc1)
- style(second-brain): pin composer to bottom of center panel (f8274bb)
- style(second-brain): switch context cards to horizontal scroll rail (7ca73fb)
- style(second-brain): switch context cards to horizontal scroll rail (df4662a)
- refactor(second-brain): simplify context UI and use explorer click-to-toggle with classic actions menu (74b2025)
- refactor(second-brain): simplify context UI and use explorer click-to-toggle with classic actions menu (2953241)
- refactor(second-brain): remove target-note workflow and replace right pane with session list (fc1b204)
- refactor(second-brain): simplify chat composer, remove mode/export UI, and disable escape-close behavior (03c5a1d)
- refactor(second-brain): drive target/context from sidebar explorer with +/- actions and resizable session-target panels (697c370)
- docs(readme): add second brain conf.json examples for openai local/remote, groq, and anthropic (aa5ee41)
- chore(build): add local preflight targets and build cleanup commands (32fe962)

### Fixed
- fix(navigation): avoid switching between cosmos and second-brain when opening notes (19c7042)
- fix(second-brain): render assistant responses progressively from stream events (2e5a1a0)
- fix(second-brain): load most recent session on first open instead of auto-creating new sessions (6e641c8)
- fix(second-brain): store config globally in user home and update init flow to write ~/.tomosona/conf.json (ae0e5dc)
- fix(frontend): resolve vue-tsc type errors in cosmos test and quick-open click handler (76258bc)

## [0.8.0] - 2026-03-01

### Added
- feat(cosmos): add cosmos tab integration and fix quick-open note activation from cosmos (9ebc8b8)
- feat(search): add hybrid/semantic/lexical modes with discoverable chips in global and cosmos search (05b26f8)
- feat(cosmos): migrate graph renderer from 3d-force-graph to force-graph 2d (638c83e)
- feat(index-ui): redesign index status modal as actionable dashboard (07dab8e)
- feat(index): precompute and persist semantic edges for full and partial index updates (d21b987)
- feat(index-modal): add copyable semantic debug commands in index info modal (3eb6e8a)
- feat(search): add local semantic indexing, hybrid rerank, and cosmos semantic links (edea2cb)

### Changed
- style(ui): tip -> hint (2a3fb04)
- style(search): english (8998cdf)
- refactor(status-bar): remove embeddings status and dead filesystem state (68af4ce)
- style(index-modal): widen modal and tighten log panel with nowrap timestamps (20c63f2)
- refactor(index-modal): remove debug command section and use fixed-height scrollable logs (d3fa319)
- style(cosmos): replace locate text button with icon-only control (ab94b15)
- chore(logging): reduce semantic edge trace logs to start/done summaries (18a1285)
- chore(debug): inspect db (6743b59)

### Fixed
- fix(quick-open): keep active command visible during keyboard navigation (746b5b0)
- fix(quick-open): keep active command visible during keyboard navigation (1f00dcc)
- fix(cosmos): prevent auto-refresh on refocus to keep graph viewport stable (3976521)
- fix(cosmos): close palette reliably and retry node focus after open-in-cosmos (55345f6)
- fix(cosmos): make node double-click always enable focus mode (0bd73ec)
- fix(index-debug): make progress/state accurate and simplify status modal (9c2f86a)
- fix(semantic): recreate sqlite-vec table when embedding dimension changes (2b17257)
- fix(cosmos): make active-note open resilient to transient reindex/database failures (c1c534c)
- fix(cosmos): ignore stale graph refresh failures and clear error on latest success (a38f071)
- fix(ui): prevent confirm modal width override on index status modal (c104109)
- fix(index): normalize wikilink/note keys with unicode NFC to restore accented backlinks (aa2ec75)
- fix(cosmos): debounce semantic query search and run fts_search in spawn_blocking (eaf75a5)
- fix(cosmos): debounce semantic query search and run fts_search in spawn_blocking (7ecbf84)
- fix(cosmos): add graph refresh retry and sqlite busy timeout to avoid transient load failures (0652a52)

## [0.7.0] - 2026-03-01

### Changed
- chore: rename meditor to tomosona (d523bd7)

## [0.6.0] - 2026-03-01

### Added
- feat(cosmos): add inline clear button to sidebar search input (55990b8)
- feat(commands): add cosmos actions to command palette (09de182)
- feat(cosmos): add folder-first colors, directional arrows, and cleaned node labels (9f1cf26)
- feat(cosmos): require explicit open from context card and add selected note preview (20024bd)
- feat(cosmos): add search-to-focus, focus mode, neighborhood expansion, and node stats panel (e100399)
- feat(cosmos): add indexed 3D wikilink graph view with session toggle and tests (99ddc61)
- feat(metadata): show created and updated timestamps in right pane (608d089)
- feat(editor): support wikilink token rendering inside html preview blocks (4067aee)
- feat(editor): add sanitized htmlBlock preview/source editing with markdown round-trip (cb32111)

### Changed
- chore(docs): remove absolute paths (c8a1600)
- refactor(cosmos): move focus controls next to selected node context (0de18ed)
- include cosmos view state in back/forward history (bfe8433)
- style(cosmos): remove filename row from selected note card (e1ce5ac)
- docs(cosmos): add module and action JSDoc for useCosmosController (7ee041d)
- refactor(cosmos): extract controller and sidebar panel with stable scrollable UI (f84197c)
- style(editor): reduce html source min-height and padding (1b6961e)
- style(editor): no margin on html block (75a2910)
- style(editor): show html block chrome only on hover or focus (11eaff8)

### Fixed
- fix(explorer): restore active note reveal on tree remount after sidebar toggle (6318991)
- fix(explorer): sync selection and reveal when opening notes from cosmos (06441a4)
- fix(editor): apply zoom scaling to paragraph font size in ProseMirror (c602599)
- fix(cosmos): align sidebar panel with atom one dark theme palette (fe2fc2b)
- fix(cosmos): improve label readability and show all labels on small filtered graphs (62fd58f)
- fix(cosmos): enlarge preview area and enable full sidebar scrolling (d0e5457)
- fix(editor): refocus editor when slash menu closes (35e2e9d)
- fix(editor): keep html source textarea aligned with highlight mirror (1964c07)
- fix(editor): move html toggle button inside block and hide it with border (68a31b4)
- fix(block-menu): preserve content in convert-to actions and map quote to quoteBlock (8f24dd5)

## [0.5.1] - 2026-02-28

### Added
- feat(editor): add smart paste html-to-markdown conversion with confidence fallback (d7597e7)

### Fixed
- fix(ui): increase default left sidebar width (7f12c8f)
- fix(editor): align block controls to content edge with minimal gap (25e3d76)
- fix(editor): set content max-width to 700px for improved readability (2b9f991)

## [0.5.0] - 2026-02-28

### Added
- feat(editor): use heroicons for inline code and link toolbar actions (0d6bec6)
- feat(properties): add smooth animated transition for expand and collapse (8484364)
- feat(ui): redesign right pane as structured analysis cards (e3474c3)
- feat(properties): keep panel collapsed by default and show header indicator when populated (2e61470)
- feat(ui): refresh light theme with modern minimalist canvas styling (633ccf1)
- feat(editor): add markdown-safe table toolbar (b916cc1)
- feat(callout): use left title as type picker trigger with heroicons (410d10f)
- feat(mermaid): support tab and shift-tab indentation in raw editor (74fba47)
- feat(editor): add tab indentation and language selector to code blocks (e7b7d3f)
- feat(editor): fix slash command menu keyboard handling and positioning (d5a6666)
- feat(theme): update dark theme to Atom One Dark colors (212d753)
- feat(editor): redesign block menu with icons, move actions, and Convert to submenu (5e9d94d)
- feat(editor): add tiptap drag handle block menu with floating actions and lock/unlock behavior (cb69ca2)

### Changed
- style(editor): unify hover and press interactions across inline toolbar actions (eaed617)
- chore(editor): remove temporary gutter debug logs (77781c2)
- perf(editor): trigger loading overlay for complexity-heavy docs below size threshold (984482a)
- perf(editor): stabilize first-load overlay until heavy async renders settle (344a563)
- refactor(editor): render in-memory multi-instance EditorContent per open tab (c814c70)
- perf(editor): avoid drag-handle remount on tab switch and refine large-doc debug logs (55991cb)
- refactor(editor): extract session status, caret outline, and layout metrics from EditorView (3167e3a)
- refactor(editor): harden setup order and extract block/title/wikilink engines with guardrails (e4d7bc0)
- refactor(editor): extract tiptap/wikilink/table/path modules and remove legacy persistence (0296814)
- refactor(editor): document composables and add file lifecycle race coverage (d94592e)
- refactor(editor): stabilize ownership by integrating lifecycle/block/table composables and splitting overlays (50f53b6)
- refactor(editor): extract documented editor modules and overlay components with expanded tests (4da4e83)
- style(ui): bigger icon (7d11279)
- style(ui): icon (1bc4b65)
- style(ui): icons (399a80c)
- style(ui): logo (d1839e1)
- style(ui): new logo (6ec1373)
- test(editor): add edge-case tab switch and session lifecycle regressions (a43813c)
- refactor(editor): introduce per-document tiptap sessions with pane-ready store (35c8160)
- refactor(ui): add shared filterable dropdown foundation and migrate code/property/slash/wikilink menus (af7c255)
- style(editor): better checkbox alignment (c84fcb6)
- docs(design): update editor implementation doc for Tiptap migration (5351c64)
- style(editor): more padding for gutter (a3f7935)
- chore(editor): remove editorjs (19464b9)
- style(ui): do not display gutter (4d276ff)
- refactor(editor): migrate wikilinks to atomic tiptap node with deterministic state plugin (26a396c)
- refactor(editor): migrate EditorView runtime from editorjs to tiptap with strict markdown compatibility (ce228f6)

### Fixed
- fix(properties): keep header title aligned across collapsed and expanded states (cd669af)
- fix(editor): clear stale block-menu selection and keep convert submenu visible (ffdfcc5)
- fix(editor): remove underline styling from h2 and h6 headings (4b3a684)
- fix(explorer): reveal and focus active file on explorer show and tab switch (aadf26f)
- fix(ui): increase overflow menu minimum width (2290ad8)
- fix(wikilink): allow arrow navigation when completion menu is hidden (bdd5e4f)
- fix(wikilink): keep edit tracking after escape so leaving range commits node (a47f705)
- fix(wikilink): preserve alias when confirming suggestions and surface create-alias label (9eddb70)
- fix(tiptap): preserve wikilink and link nodes in list item import (a6a7426)
- fix(editor): apply dark theme styles correctly to wikilink menu (8eee1ff)
- fix(editor): remount drag handle per active document to restore gutter controls on tab switch (2ab45aa)
- fix(app): suppress editor refocus when opening files from explorer (d6a8fab)
- fix(app): suppress editor refocus when opening files from explorer (b293528)
- fix(editor): initialize first-load caret at doc start when no snapshot exists (376d4d0)
- fix(editor): avoid synthetic caret capture on unfocused tab switches (0823f99)
- fix(editor): lower large-doc loader threshold to 40k and cover with test (3149d2e)
- fix(editor): stabilize outline reveal targeting and extract right pane component (31ce0c8)
- fix(editor): restore content styles after css extraction by replacing deep selectors (6e616c8)
- fix(ui): apply dark theme tokens to filterable dropdowns and task checkboxes (ccab330)
- fix(markdown): support emphasis wrapping around inline links and wikilinks (67614eb)
- fix(editor): replace prompt link action with inline format toolbar popover (3850bd1)
- fix(table): eliminate edge-handle flicker with hover hysteresis and gapless rails (491dd7a)
- fix(callout): position kind dropdown menu as overlay (d6c1109)
- fix(selection): normalize node-selection snapshots to prevent random range restore (2b94d6e)
- fix(mermaid): restore visible edit mode by binding is-editing wrapper class (ebe30f9)
- fix(editor): track docChanged transactions so code block language changes autosave (6abe845)
- fix(editor): only arm slash suggestions from tiptap keydown to prevent auto-open on file load (4d5b288)
- fix(editor): teleport slash and wikilink menus to body for correct viewport positioning (a8df75d)
- fix(editor): show cursor in empty checkbox lines (94d07d4)
- fix(editor): align checkboxes to top when nested (6079c2a)
- fix(editor): stop wikilink transaction recursion and stabilize wikilink menu anchor (47670c1)
- fix(editor): sync slash dropdown from tiptap update and selection events (ca55a59)
- fix(editor): restore stable block handle alignment by removing lh transform and using left placement (1689efd)

## [0.4.1] - 2026-02-26

### Changed
- test(shortcuts): add regression coverage for global shortcut target gating (c732565)

### Fixed
- fix(a11y): enforce modal focus isolation and block background shortcuts (d3e1b9e)
- fix(shortcuts): allow global keybindings from search panel input (4435a68)
- fix(search): keep quick-open file index consistent across create/delete/rename events (ba4e23d)
- fix(ui): restore focus after modal close for keyboard flow continuity (3ce7a6f)
- fix(ui): harden keyboard/modal flows and remove dead-end sidebar states (28c94df)

## [0.4.0] - 2026-02-25

### Added
- feat(editor): enable rich inline formatting in table cells and enforce heading mode at creation (4dee4cc)
- feat(editor): add strikethrough and underline inline formatting with markdown round-trip support (deafedd)

### Changed
- docs(design): add EditorView implementation architecture and composables guide (52be6bd)
- refactor(editor): remove obsolete checklist debug mode and styles (61a3684)
- refactor(editor): extract tools slash commands and mermaid dialog with documented modules and wiring tests (aa8baa0)
- refactor(editor): extract block mutation and caret placement helpers into composable with insertion tests (a1b651f)
- refactor(editor): extract EditorJS instance lifecycle into composable with wiring tests (b04ca41)
- refactor(editor): extract zoom state and persistence into useEditorZoom with bounds tests (73dc24a)
- refactor(editor): extract outline and anchor navigation into composable with retry tests (ce52b58)
- refactor(editor): extract caret snapshot/restore into useEditorCaret with round-trip tests (47ea8ef)
- refactor(editor): extract virtual title behavior into composable with invariant tests (41848a6)
- refactor(editor): extract save lifecycle into composable with focused branch tests (566a064)
- refactor(editor): extract document load lifecycle into composable with deterministic vitest coverage (bb69e4d)
- docs(history): add TSDoc for useDocumentHistory behavior and invariants (688a1de)
- refactor(editor): extract input interaction handlers into useEditorInteraction with focused vitest coverage (8ccbfb1)
- docs(editor): document editorPerf module and mutation helpers (58ed9c0)
- refactor(editor): extract wikilink behavior and interaction helpers with vitest coverage (05fbf1d)
- refactor(editor): extract wikilink behavior into composable with vitest coverage (99a452f)
- test(editor): add vitest coverage for useCodeBlockUi behavior and observer wiring (8e5fb42)
- refactor(editor): extract editor ui panels and overlays into dedicated components (2b2fcb4)
- refactor(editor): extract code block UI behavior into useCodeBlockUi composable (dd088d1)
- refactor(editor): extract persistence/frontmatter behaviors, add vitest coverage, and standardize docs/comments (73cac92)

### Fixed
- fix(editor): enforce table headers on creation and save with custom TableTool wrapper (d5c4d5d)
- fix(docs): rename docs (7a86643)
- fix(editor): prevent code-block scroll jump on unrelated sibling mutations (558f33f)

## [0.3.3] - 2026-02-25

### Changed
- refactor(editor): remove date highlight mode and keep Cmd/Ctrl-gated date navigation (a509caa)

## [0.3.2] - 2026-02-24

### Added
- feat(editor): show date tokens as blue underlined links while Cmd/Ctrl is held (4a14c41)

### Fixed
- fix(editor): use indeterminate loading state during main-thread-blocking phases (06f0b54)
- fix(explorer): hide hidden directories from tree listing (168092c)
- fix(backlinks): detect wikilink targets correctly when alias is present (8d75bd5)
- fix(editor): delay autosave while editing virtual title (c87b3c4)
- fix(editor): open external links via system browser with tauri allowlisted command (3c2994f)
- fix(editor): force JetBrains Mono for code block textarea (7c25109)

## [0.3.1] - 2026-02-24

### Added
- feat(wikilinks): make Tab insert draft link text instead of finalizing completion (fd4e279)
- feat(wikilinks): auto-alias deep targets to last path segment on completion (8007705)

### Fixed
- fix(wikilink-menu): differentiate keyboard selection from hover state (d44e799)

## [0.3.0] - 2026-02-24

### Added
- feat(code): enable word wrap by default and add wrap toggle button (2f971d7)

### Changed
- perf(editor): batch code block UI refresh and gate wikilink sync on large notes (6f5a457)
- test(quote): cover inline markdown formatting in custom quote renderer (94d2b25)
- refactor(quote): replace editorjs quote plugin with custom multiline quote tool (8c22756)
- style(lists): increase line-height and spacing for unordered, ordered, and checklist items (544185f)
- style(code): show code block action buttons only on hover or focus (e4249d5)

### Fixed
- fix(tables): support inline markdown formatting in table cells (c92ad3c)

## [0.2.12] - 2026-02-24

### Added
- feat(ui): add platform-aware keyboard shortcuts modal accessible from palette and overflow menu (817cc0c)
- feat(palette): add editor zoom in/out/reset actions to command palette (cd39888)
- feat(ui): add zoom section to overflow menu and wire editor zoom actions (f31cfa8)

## [0.2.11] - 2026-02-23

### Added
- feat(editor): add editor-only zoom shortcuts with persisted typography scaling (5d808bd)

## [0.2.10] - 2026-02-23

### Added
- feat(editor): augment EditorJS code tool with autosize, copy feedback, and improved styling (d372862)

### Changed
- chore(fonts): confirm JetBrains Mono is loaded from Google Fonts (202235f)
- chore(editor): remove wikilink debug logging instrumentation (440c2d9)

### Fixed
- fix(markdown): render html-like unknown markup as escaped paragraph text (808481f)
- fix(editor): restore checklist checkbox vertical offset formula to plugin baseline (99a65c2)
- fix(markdown): parse indented blocks as code instead of unsupported raw (f01c709)
- fix(editor): make wikilink completion popup positioning scroll-aware (cb74d52)
- fix(editor): clamp wikilink popup position to editor viewport (7ad57d6)
- fix(editor): prevent wikilink suggestion popover text overflow (18ef08f)
- fix(markdown): avoid italic parsing for intraword underscores in wikilinks (2d5e0a7)
- fix(editor): ensure stable non-empty caret node after wikilink collapse in lists (89c2b27)
- fix(editor): preserve wikilink alias when re-editing existing links (b6747b3)
- fix(markdown): preserve nested list hierarchy when loading and round-tripping (eb192b2)
- fix(markdown): parse tables with empty header rows correctly (d9dd9d2)

## [0.2.9] - 2026-02-23

### Fixed
- fix(editor): align ordered and unordered list markers to text baseline (43a983b)

## [0.2.8] - 2026-02-23

### Added
- feat(ignore): apply .gitignore and .tomosonaignore to watcher events and explorer listing (613a910)

### Changed
- test(watcher): add exhaustive rust and vue watcher event planning test suites (0806c90)
- Suggested commit message: feat(workspace): replace explorer polling with recursive native fs watcher events (077e8e5)
- chore: changelog (bdd3e23)

### Fixed
- fix(editor): restore auto list conversion for dash and ordered shortcuts (121d836)

## [0.2.7] - 2026-02-22

### Added
- feat(navigation): add long-press and context-menu history dropdown for back/forward (3540288)
- feat(navigation): add browser-style document history with back/home/forward UI and shortcuts (05ffa20)

### Changed
- test(security): add frontend regression tests and remove stale workspace IPC args (e223078)
- test(security): add regression coverage for workspace path guards and protected directories (70fb028)
- refactor(indexing): replace external find with in-process markdown traversal (83989d3)

### Fixed
- fix(security): narrow tauri core capability permissions for main window (baa5fbf)
- fix(security): scope external open commands to workspace and remove broad opener capability (923f30d)
- fix(security): remove v-html snippet rendering, enforce CSP, and allowlist external link schemes (20b4841)
- fix(workspace): surface protected-folder rejection when selecting workspace (6f4690e)

## [0.2.6] - 2026-02-22

### Added
- feat(wikilinks): add heading and block anchor navigation for intra-note links (cfc6d1a)

### Changed
- chore(editor): remove temporary wikilink arrow debug instrumentation (b62126a)
- refactor(editor): remove redundant local status footer from EditorView (1b71759)
- style(chrome): restore tab separators and reduce status bar font size (02c71c7)
- style(layout): soften pane splitters with ghost resize handles (2ede800)
- style(ui): tighten tab hierarchy and harden status bar density (a3858b2)

### Fixed
- fix(wikilinks): keep autocomplete insertion in raw mode for post-selection edits (4350284)
- fix(wikilinks): correct caret boundary detection for arrow-based raw link editing (908c304)
- fix(mermaid): apply dark styling to template select dropdown and options (71a5abe)
- fix(status-bar): shorten editing label to prevent footer shift (e2e7950)

## [0.2.5] - 2026-02-22

### Added
- feat(command-palette): add theme switch actions (light/dark/system) (499ed98)
- feat(shortcuts): add Cmd/Ctrl+E to open explorer sidebar (50184fb)
- feat(search): debounce live query search and show empty state only after executed search (4e767fe)

### Changed
- style(menu): align theme actions with overflow item icon and typography standards (3fbee44)
- refactor(ui): iconify activity bar and move command palette into overflow menu (d37b517)
- refactor(topbar): use icon-only toolbar buttons for search, command palette, and overflow (557e187)
- refactor(tabs): replace close text with Heroicons XMarkIcon (67ad9ca)

### Fixed
- fix(search-ui): use icon go button and suppress empty-state for blank query (08fd49d)
- fix(properties): correct dark-mode styling for property dropdown and token input (83e44ba)
- fix(editor): theme EditorJS popover variables for dark mode (013b2ce)
- fix: restore caret position (f6699d6)
- fix(editor): preserve per-tab scroll position when switching files (3681cb3)

## [0.2.4] - 2026-02-22

### Changed
- style(editor): override EditorJS list gap variables to reduce vertical spacing (b6f2f57)
- style(editor): soften text tone and tighten heading/list typography (0d749be)
- style(typography): switch UI font to Geist (c685254)
- style(typography): load IBM Plex Sans and JetBrains Mono via Google Fonts (5d06c55)

## [0.2.3] - 2026-02-22

### Added
- feat(explorer): add heroicons to context menu actions (0400199)
- feat(explorer): use modals for new note/folder with parent path prefill (b7bb225)

### Changed
- style(editor): compact properties panel header and collapsed layout (8db95ed)

### Fixed
- fix(explorer): add tooltips for new note and new folder toolbar actions (a517616)

## [0.2.2] - 2026-02-22

### Changed
- ci(release): add Linux AppImage build and upload for amd64/arm64 (da86890)

## [0.2.1] - 2026-02-22

### Added
- feat(editor): add mermaid block with templates and markdown fence round-trip (3f7bd64)
- feat(editor): replace warning plugin with custom obsidian-style callout block (de354d2)
- feat(editor): add table and callout blocks with markdown round-trip support (6043a44)

## [0.2.0] - 2026-02-22

### Added
- feat(index): add manual rebuild action and switch sqlite note paths to workspace-relative (cbd24a6)
- feat(search): index frontmatter properties and support property-filter queries (28bef43)
- feat(properties): add Obsidian-compatible frontmatter editor with workspace type schema (1607270)

### Fixed
- fix(notifications): add typed auto-dismissing toast system with success/info/error tones (1b1f84b)
- fix(editor): restore mouse scrolling by making properties/editor shell a flex column (bf0a1cd)

## [0.1.9] - 2026-02-22

### Added
- feat(new-note): support nested paths with dot-segment normalization inside workspace (a913a2e)
- feat(command-palette): use dedicated modal for open-specific-date action (744a9e2)

### Changed
- refactor(editor): open daily notes as real files and focus first editable block on load (4d82564)

### Fixed
- fix(daily-notes): open new day notes without prefilled heading (ceeca6c)

## [0.1.8] - 2026-02-22

### Added
- feat(command-palette): add inline open-specific-date input with YYYY-MM-DD parsing (462fcc5)

### Changed
- chore: remove bootstrap.sh (095e178)

### Fixed
- fix(new-note-modal): show and clear validation errors inline near path input (628de09)
- fix(notes): auto-append .md when creating new note from modal (ed8841c)
- fix(input-keyboard): prevent cmd+arrow propagation from modal inputs (ee52051)
- fix(command-palette): replace new-file prompt with dedicated modal (ce1313f)

## [0.1.7] - 2026-02-22

### Changed
- chore(makefile): print manual review and tag/push guidance after prepare-release (ffeca34)

## [0.1.6] - 2026-02-22

### Changed
- refactor(release): split prepare-release into version and changelog scripts (4cd446e)
- build(makefile): add prepare-release target with vX.Y.Z validation and version sync (6909807)

## [0.1.5] - 2026-02-21

### Changed
- bug: click outside link compress it (bb0c310)

### Fixed
- fix(editor): unify markdown inline code with Editor.js inline-code style (61083ae)
- fix(explorer): detect tauri string errors for conflict modal fallback (5404b47)
- fix(editor): expand regular hyperlinks to markdown tokens during keyboard navigation (47838af)
- fix(tabs): save dirty note before tab switches (4be17bc)
- fix(editor): persist dirty note before wikilink navigation (405216c)

## [0.1.4] - 2026-02-21

### Changed
- ci(release): install xdg-utils for linux arm64 appimage bundling (94bd0ce)
- chore: bump version (18ffd9c)

## [0.1.3] - 2026-02-21

### Changed
- ci(release): add linux arm64 release build alongside amd64 (7ba5edb)

## [0.1.2] - 2026-02-21

### Added
- feat(wikilinks): prompt before rewriting links on note rename (d5f1200)
- feat(palette): add open and close workspace actions (c020648)
- feat(ui): promote workspace open action and add close workspace menu item (413597d)

### Changed
- refactor(toolbar): remove workspace open icon and add close icon to close-workspace action (434bf5f)

### Fixed
- fix(tauri): store workspace sqlite in .tomosona (b038695)

## [0.1.1] - 2026-02-21

### Changed
- chore: ci (2d840fe)
- chore: changelog (698da3e)
- add MIT LICENSE (4ad9049)

## [0.1.0] - 2026-02-21

### Added

### Changed
First release

### Deprecated

### Removed

### Fixed

### Security
