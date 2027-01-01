# Changelog

All notable changes to Foldable Content. The latest released version is 0.6.7.

## 0.6.7 — 2027-01-01

- Keep the prose-fold **Edit** button directly beside the fold title in both collapsed and expanded states. Remove the hover-revealed secondary Collapse button; use the summary row or its left disclosure chevron to collapse normally. The floating top-right Collapse button remains available when a long expanded fold's header has scrolled out of view.
- Clicking the fold's left disclosure arrow while inline-editing now saves the current title and body and collapses the fold in Reading view and Live Preview. Clicking inside the title input only places the text cursor. Saving an unchanged draft (for example a fresh empty fold) also restores the rendered summary and Edit button. The desktop smoke suite covers both views (35 checks).
- Update the fold DOM tests, desktop smoke assertions, and README descriptions for the single summary-based collapse control.

## 0.6.6 — 2027-01-01

- Replace the separate **Edit fold visually** dialog with in-place editing: a labeled pencil **Edit** button in a rendered prose fold's summary opens a **Title** input and a **Content (Markdown)** textarea inside that fold in both Reading view and Live Preview. **Save** / ⌘/Ctrl+Enter writes back only that fold; **Cancel** / Esc discards the draft. The old dialog command and its default shortcut are removed; the code-block fold pencil still reveals its source for editing.
- Make ⌘H / Ctrl+H create a fold and open that inline editor in one step: **New editable fold** wraps the selection, creates a prose fold at the cursor, or edits the fold under the cursor. A standalone `<details>` line is completed and opened for editing rather than left as a raw skeleton. Add **Edit the fold at the cursor** (⌥⌘E / Ctrl+Alt+E); automatic skeleton typing remains available separately.
- Put the pencil and the word **Edit** in the always-visible inline-edit button so the affordance is easier to discover.
- Add 9 tests for line-start offsets and new-fold shortcut planning (105 total).
- Stabilize the desktop smoke check by waiting for the settled top-level Reading-view fold before clicking its summary.

## 0.6.5 — 2026-12-31

- Add **Edit fold visually**, a dialog for editing a prose or code-block fold's title, content, and initial expanded state with a live Markdown/code preview. It edits the innermost fold under the cursor, wraps a selection, or inserts a new fold; default shortcut ⌥⌘E / Ctrl+Alt+E.
- Add 10 Vitest tests for visual-editor target resolution (96 total).
- Harden the desktop smoke runner's waits for note switching, container fold enhancement, and lazy prose bodies, avoiding timing-dependent false failures between Obsidian 1.8.7 and 1.16.2.

## 0.6.4 — 2026-12-29

- Reduce per-edit work in Live Preview: plain same-line edits reuse the previous document scan instead of scanning the whole note (when the change cannot affect fold or container syntax), selection-only moves reuse a cached span index and avoid a second index build, bulk fold-state overrides clone the transaction map once, and width synchronization uses one per-view resize observer with coalesced animation frames instead of one observer per fold.
- Cache Reading-view reflow scan results and line/details indexes, and batch width reads before style writes.
- Add 10 Vitest tests (86 total), including cached selection-index, multi-cursor, and scan-reuse guard coverage. Extend `npm run benchmark` with same-line reuse and 1.1 MB large-document diagnostics.

## 0.6.3 — 2026-12-28

- Speed up parsing and Live Preview rendering: fold scanners now share one split/comment-mask pass, `scanDocument` finds all fold ranges in a single pass, list-container lookup is linear, and Live Preview no longer rescans the document or rebuilds fold decorations for selection-only changes. The 378 KB mixed benchmark now scans in ~8.4 ms; the 800-list-container stress case drops from ~161 ms to ~1.6 ms.
- Add a reusable desktop smoke suite, `npm run smoke:obsidian`: 31 checks across Reading view, Live Preview, nested and container folds, blockquoted code folds, cursor entry/exit of folds, bulk commands, and the settings tab. It was verified on Obsidian 1.8.7 and 1.16.2.
- Add happy-dom tests for the shared fold DOM helpers and settings-data parsing tests, and make stored fold-state parsing tolerant of malformed entries. The unit suite now has 76 tests.
- Document the desktop smoke workflow and the tested Obsidian versions in both READMEs.

## 0.6.2 — 2026-12-28

- Documentation-only release: refresh and localize the README screenshots. The English README now uses English screenshots, while the Chinese README uses its own `.zh` screenshots; the demos show the current 0.6.1 interface and settings.
- No runtime or plugin-code changes. `main.js` and `styles.css` are unchanged from 0.6.1; only the version in `manifest.json` changed. 61 unit tests pass.

## 0.6.1 — 2026-12-27

- Add **Paste clipboard text as a fold block**: read the clipboard when the command runs, replace the selection or insert at the cursor, and use compact code-block fold tags when the target is inside a fenced code block.
- Add **Suggest a fold after pasting long content** (on by default): after a paste of at least 8 lines or 500 characters, show a **Fold this** notice for about 12 seconds. Clicking it wraps only the pasted text and preserves the surrounding content; if the note changes first, it refuses to insert a fold.
- Add 5 clipboard-helper and snippet tests; 61 unit tests.

## 0.6.0 — 2026-12-26

- Add a continuous-integration workflow for Node 22 that type-checks, tests, runs the parser benchmark, builds, packages, and uploads the packaged plugin.
- Unify fold interaction for blockquotes, Callouts, list items, and nested prose folds: apply the fold card styling and hover/focus **Collapse** control in Reading view as well as Live Preview. An expanded top-level prose fold in Live Preview also exposes its **Collapse** control on hover/focus; it stays visible on touch screens.
- Support nested prose `<details>` blocks: Reading view rebuilds both outer and inner folds; Live Preview renders the outer fold as the interactive widget and keeps inner folds toggleable in its body. Discard duplicate late render fragments when switching notes or views.
- Support code-block folds inside blockquoted fenced code blocks in Live Preview by rendering the whole blockquote.
- Add **Expand all fold regions** and **Collapse all fold regions** commands for the active view.
- Add **Restore fold state after restart** (off by default; requires **Remember fold state for this session**). Top-level prose and code-block fold choices can now be remembered for the session and optionally persisted in plugin data, never in note text.
- Clarify the different copy scopes: the Reading-view block button is now **Copy full code** (includes folded lines); the Live Preview collapsed fold-header button remains **Copy folded content** (only hidden lines, hidden when expanded). Update the settings explanations and localized labels.
- Enable mobile plugin loading (`isDesktopOnly: false`) and add touch rules so copy, collapse, and edit controls stay visible without hover and offer 32 px targets. The narrow layout was checked with touch emulation; test on a physical iOS/Android device before relying on it.
- Add `npm run benchmark` (also run in CI) for a deterministic parser workload, and add a manifest test that guards the mobile declaration.
- Split release history into this file and add regression tests; 56 unit tests at the time of writing.


## Release history

- **0.5.24** — Render blockquotes, Callouts, and lists containing prose folds as whole container blocks in Live Preview, so list markers and indentation survive and folds open and close correctly. Add whole-container edit-source controls, container-scanning tests, a Live Preview screenshot, and updated support scope. 54 unit tests.
- **0.5.23** — Fix `<details>` detection inside HTML comments and four-space-indented prose blocks, and prevent stale prose-fold state from leaking between notes in Reading view. Document the tested support scope for folds inside blockquotes, callouts, lists, code blocks, and other Markdown containers. 48 unit tests.
- **0.5.22** — Add default shortcuts (⌘H / Ctrl+H to complete the fold skeleton; ⇧⌘H / Ctrl+Shift+H to wrap a selection) with conflict guidance in the settings and READMEs. Add a localized before/after illustration, GitHub bug report and feature request forms, and Help and feedback links in the settings page.
- **0.5.21** — Add the **Complete the fold skeleton** command, available in the command palette and assignable through Obsidian's native **Settings → Hotkeys**. It also works when automatic completion is off. Document shortcut setup and command behavior in both languages.
- **0.5.20** — Add auto-completion of a `<details>` / `<details open>` line into a complete fold skeleton in Source mode and Live Preview. The cursor lands inside `<summary>`, indentation and attributes are preserved, and the completion also works inside fenced code blocks. Can be disabled in settings.
- **0.5.19** — Add an **Edit fold source** pencil button to code-block folds in Live Preview. It reveals the raw tags and selects the summary title so both the summary and `<details>` attributes can be edited in place.
- **0.5.18** — Add the hover/focus chevron button to Reading-view folds, plus a sticky floating **Collapse** control for long Reading-view folds.
- **0.5.17** — Localize the generated fallback fold title (`详情` in Chinese UI, `details` in English UI); explicit `<summary>` titles stay verbatim.
- **0.5.16** — Follow Obsidian's UI language for settings, hint examples, button labels, copy feedback, and accessible fold/copy labels in both Chinese and English.
- **0.5.15** — Attach the floating Collapse button to the fold's right border at the top of the visible page instead of leaving it at the outer edge of the editor.
- **0.5.14** — Keep the expanded frame continuous through long virtualized folds with per-line borders, and add a top-right floating Collapse button while a fold header is scrolled out of view.
- **0.5.12** — Make the expanded fold frame accent-colored and more visible; mirror the actual gutters added by line-number plugins (fixes header position shifting with Code Block Numbers).
- **0.5.13** — Draw the Live Preview fold frame as one overlay so its left edge is not hidden by line-number gutters, and add a hover-revealed Collapse button on expanded folds.
- **0.5.11** — Keep the Live Preview fold title and arrow in the same position when toggling, and mirror the code line insets on the expanded header.
- **0.5.10** — Add a subtle framed area around expanded code-block folds in Reading view and Live Preview.
- **0.5.9** — Raise the minimum Obsidian version to 1.8.7, matching the `getLanguage()` API used for language detection.
- **0.5.8** — Address source-review findings: use Obsidian DOM helpers, `getLanguage()`, declarative setting definitions, and safe Prism token rendering without `innerHTML`; declare the CodeMirror packages as runtime dependencies.
- **0.5.7** — Address community directory review warnings: use an ASCII period in the manifest description, remove the `!important` overrides and `text-indent` usage, and provide this English README.
- **0.5.6** — Renamed the plugin and repository to **Foldable Content** (plugin ID `foldable-content`); marked desktop-only with `isDesktopOnly: true`.
- **0.5.5** — The Live Preview collapsed-fold copy button copies only the folded lines. Expanded fold headers match adjacent code line width, including themes that narrow code lines.
- **0.5.4** — Removed extra blank rows in Live Preview expanded code folds and hid right-side metadata, copy button, and separators while expanded.
- **0.5.0** — Unified prose and code-block folds on `<details>` / `<summary>` tags.
