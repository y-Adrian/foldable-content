# Foldable Content

[简体中文](README.zh.md) · [GitHub repository](https://github.com/y-Adrian/foldable-content) · [Report a bug](https://github.com/y-Adrian/foldable-content/issues/new?template=bug_report.yml) · [Issues](https://github.com/y-Adrian/foldable-content/issues)

**Foldable Content** is an Obsidian plugin that keeps the main thread of a tutorial short and readable. Long logs, full command output, and optional explanations can be folded away until a reader needs them. Prose and parts of code blocks use the **same `<details>` / `<summary>` tags**.

![Before and after folding a long command output in a tutorial](docs/before-after.png)

![Part of a code block folded while surrounding code stays visible](docs/demo-code-fold.png)

- **Fold prose:** write `<details>`, `<summary>Title</summary>`, and `</details>` directly in a note. No `>` prefix on every line and no outer code fence are needed. Lists, tables, math, images, callouts, and ordinary code blocks work inside.
- **Fold part of a code block:** put the same tags inside a normal fenced code block, around only the lines you want to hide. The rest of the code block remains visible; the whole block does not become a fold. Both Reading view and Live Preview are supported.
- **New editable fold in one step:** press ⌘H (macOS) or Ctrl+H (Windows/Linux) with the cursor or a selection to create a prose fold and immediately open its inline title and Markdown body editor. With the cursor inside an existing prose fold, the same command edits that fold. Typing `<details>` or `<details open>` on a line by itself still auto-completes to the skeleton for manual authoring.
- **Edit rendered prose folds in place:** every top-level rendered prose fold has a labeled pencil **Edit** button in its summary row. In Reading view or Live Preview, click it — or use **Foldable Content: Edit the fold at the cursor** (⌥⌘E / Ctrl+Alt+E) — to edit the summary and Markdown body directly inside the fold, without opening a dialog. **Save** or ⌘/Ctrl+Enter updates only that fold; **Cancel** or Esc discards the draft.
- **Fold pasted content in one click:** after a long paste, a short-lived notice offers **Fold this**. It wraps only the pasted text, in a prose fold or a compact code-block fold depending on where you paste. The command **Paste clipboard text as a fold block** does the same thing directly from the command palette.
- **Folds in a blockquote, Callout, or list:** a prose fold placed inside one of these containers now follows the container's formatting in both views. In Live Preview the whole container is rendered from source so quote prefixes, Callout styling, list markers, and indentation stay intact; a hover pencil reveals the source.
- **Open or close everything:** use **Foldable Content: Expand all fold regions** or **Collapse all fold regions** in the command palette. Turn on **Restore fold state after restart** to remember plugin-managed fold choices between Obsidian sessions.
- **Clear copy actions:** in Reading view the block button is labelled **Copy full code** and includes folded lines; in Live Preview the collapsed fold header's button is labelled **Copy folded content** and copies only the hidden lines. It hides when the fold is expanded.

## Installation

### Try the demo vault

1. Download and extract [the demo vault archive](release/foldable-content-demo-vault-0.6.6.zip).
2. In Obsidian, choose **Open folder as vault** and select the extracted `foldable-content-demo-vault` folder.
3. On first launch, Obsidian asks whether to trust the vault's plugins. Choose **Trust author and enable plugins**; the plugin will not run in Restricted Mode.
4. Open `折叠示例.md` (the bundled demo note) and click a fold title to expand or collapse it.

The demo vault already contains the built plugin, a sample note, and recommended settings. It opens in Reading view by default.

### Install in an existing vault

1. Close Obsidian, or make sure an existing plugin with the same ID is backed up.
2. Download and extract [the plugin archive](release/foldable-content-0.6.6.zip), then place its `foldable-content` folder at:

   ```text
   <your vault>/.obsidian/plugins/foldable-content/
   ```

   The folder should directly contain `main.js`, `manifest.json`, and `styles.css`.

3. Restart Obsidian, open **Settings → Community plugins**, turn off Restricted Mode, and enable **Foldable Content**.

Foldable Content is listed in the [Obsidian Community directory](https://community.obsidian.md/plugins/foldable-content). Install it from **Settings → Community plugins → Browse**, or open the directory page and choose **Install**.

Requires Obsidian **1.8.7 or later**. Version 0.6.6 was tested on macOS desktop with Obsidian 1.8.7 (the minimum supported version) and 1.16.2; the 1.16.2 pass also included line numbers in Live Preview and the Code Block Numbers plugin. The 31-check desktop smoke suite passed on both versions; the current suite adds four inline-editing checks (35 total) and was verified on 1.16.2. The manifest is enabled for desktop and mobile. Touch-screen controls stay visible without hover and have 32 px targets; the narrow mobile layout was checked with touch emulation, but an actual iOS/Android device pass is still recommended.

## Usage

### Prose: `<details>` and `<summary>`

Start with `<details>` on its own line, put the title in `<summary>` on the next line, and close with `</details>` after the body:

````markdown
<details>
<summary>View the full output</summary>

Check a few fields on the server first:

- First check
- Second check

```bash
systemctl cat demo-api
```

**Conclusion:** this is still ordinary Markdown.
</details>
````

- `<details>` starts collapsed. Use `<details open>` to start expanded. Leave a blank line between `<summary>` and the body, and put `<details>`, `<summary>`, and `</details>` on their own lines.
- `<details open><summary>Title</summary>` on one line is also accepted. When `<summary>` is omitted, the title is `details` in English UI and `详情` in Chinese UI.
- Content between the tags is rendered as ordinary Markdown: lists, tables, math, images, callouts, and fenced code blocks are supported. `<details>` text inside a fenced code block is not mistaken for prose folding.
- Nested prose folds are supported. Reading view rebuilds inner and outer folds; Live Preview renders the outer fold as the interactive widget and nested folds stay clickable inside its rendered body. Close inner pairs before outer ones; unclosed tags do not produce a fold region.
- In Live Preview, top-level prose folds are rendered as clickable units. Click the labeled **Edit** button (pencil icon and text) in the summary row, or use **Foldable Content: Edit the fold at the cursor**, to edit the title and Markdown body in place (see below). Moving the cursor into a fold's line range temporarily shows its raw source; the fold is rendered again when the cursor leaves it.

**Automatic fold skeleton:** in Source mode or Live Preview, finish typing a line that contains only `<details>` or `<details open>`. The plugin expands it to the full block and places the cursor inside the empty `<summary>` so you can type the title immediately:

```markdown
<details>
<summary></summary>

</details>
```

Indentation and attributes are preserved, and the same completion works inside fenced code blocks. It does not run on inline `<details>` text or on an already completed tag. Turn it off with **Settings → Foldable Content → Auto-complete the fold skeleton**; this disables only the automatic trigger, not the command.

### Edit a rendered prose fold in place

In both **Reading view** and **Live Preview**, a rendered prose fold has a labeled pencil **Edit** button in its summary row. Click the button, or run **Foldable Content: Edit the fold at the cursor** with the cursor inside a prose fold, to turn that fold into an inline editor: the summary becomes a **Title** input and the body becomes a **Content (Markdown)** textarea. The rest of the note stays visible around it.

- **Save** or ⌘/Ctrl+Enter writes the new title and body back to the same `<details>` block, closes the editor, and moves the cursor outside the fold so it renders again. Only the summary and body are replaced; the fold's explicit `open` attribute and the surrounding blank lines and code fences are kept.
- While editing, clicking the disclosure arrow at the left of the title also saves the current draft and collapses the fold. Clicking inside the title input only places the text cursor there.
- **Cancel** or Esc closes the editor without changing the note. Plain Enter in the title input moves focus to the body without saving.
- The body accepts ordinary Markdown. After saving, the result is rendered in the fold; headings, bold text, lists, and links appear as Markdown rather than raw source.
- The **Edit** button is added to top-level prose folds. A fold nested inside another fold or inside a blockquote, callout, or list still renders, but has no inline editor; switch to Source mode to edit that source.
- Editing a **code-block fold** uses the pencil **Edit fold source** button in its header described below. It selects the raw `<details>` / `<summary>` source instead of opening a form.

The `<details>` block remains the source of truth: the inline editor replaces only the target fold's markup and never rewrites the rest of the note.

### Paste long content into a fold

When you paste at least **8 lines or 500 characters**, a notice appears for about 12 seconds with a **Fold this** button. Clicking it wraps only the text that was just pasted inside `<details>` / `<summary>` / `</details>`, leaving the text before and after it untouched. The default title is `Pasted content` (`粘贴内容` in Chinese UI). If you change the note after the notice appears, the action refuses to guess and tells you the content changed.

The same operation is available immediately as **Foldable Content: Paste clipboard text as a fold block**. It reads the clipboard when you run it, replaces the current selection when there is one, or inserts at the cursor otherwise. When the insertion point is inside a fenced code block, the generated fold is a code-block fold and omits the extra blank line after `<summary>` so the code block stays valid. The command has no default shortcut.

Turn the offer off with **Settings → Foldable Content → Suggest a fold after pasting long content**. The command remains available. The suggestion never changes the note until you click **Fold this**.

### Keyboard shortcuts

Three editor commands have default shortcuts:

| Command | macOS | Windows / Linux |
| --- | --- | --- |
| Foldable Content: New editable fold | ⌘H | Ctrl+H |
| Foldable Content: Wrap selection in a fold block | ⇧⌘H | Ctrl+Shift+H |
| Foldable Content: Edit the fold at the cursor | ⌥⌘E | Ctrl+Alt+E |

You can change or clear a default in **Settings → Hotkeys**: search for **Foldable Content** and click the `+` next to a command to record a different key combination. Obsidian stores these bindings on your device. A custom shortcut recorded for one of these commands takes priority over the plugin's default.

Defaults can collide with system shortcuts or other plugins. On macOS, ⌘H normally hides the app; in many editors Ctrl+H opens Find and replace. If one of these shortcuts does not trigger as expected, reassign it in that same Hotkeys screen. **New editable fold** still works when automatic completion is off: with the cursor inside a rendered prose fold it opens the inline editor; with a selection, or with no selection at the cursor, it inserts a prose fold and opens the editor (preserving the indentation of an empty line); on a standalone `<details>` or `<details open>` line it completes that line and opens the editor. Called from Source mode, it switches to Live Preview first so the editor can appear.

An expanded prose fold from the demo vault, containing ordinary Markdown and code blocks:

![An expanded Markdown fold containing regular code blocks](docs/demo-markdown-fold.png)

### Part of a code block: the same tags inside the block

In a **normal fenced code block**, wrap the lines to hide with the same `<details>`, `<summary>`, and `</details>` tags. Code outside the tags stays visible:

````markdown
```bash
$ npm run build
<details>
<summary>Full build output</summary>
> demo-api@0.4.2 build
> tsc --noEmit && node scripts/bundle.mjs

✓ TypeScript type check passed
Build finished successfully.
</details>
$ echo $?
0
```
````

After rendering, `$ npm run build` and `$ echo $?` / `0` remain visible at all times, while the middle can be expanded independently. **This folds part of a code block, not the whole block.** Multiple independent fold regions can exist in one block; they cannot be nested. An opening tag inside an existing region is hidden as ordinary content, and an unmatched tag is displayed as source code.

The fence language (for example `bash` or `json`) sets the syntax highlighting. The visible code and the expanded fold body use the same language. Unknown or missing languages are displayed as plain text.

An expanded fold body gets an accent-colored frame and tinted background in both Reading view and Live Preview, so the unfolded region stays easy to tell apart from the surrounding code. The header title and arrow keep their position when toggling; only the arrow rotates. This also works with line-number plugins that add extra left padding to code lines.

In both **Live Preview and Reading view**, collapse a fold by clicking its summary row or the disclosure chevron on its left. The pencil **Edit** button stays directly beside the fold title whether the fold is collapsed or expanded; it never moves to the right on hover.

In Live Preview, a code-fold header also has a pencil **Edit fold source** button, usable whether the fold is collapsed or expanded. Clicking it temporarily reveals the raw `<details>` / `<summary>` source and selects the summary title, so typing replaces the title; click the tags to edit the `<details>` attributes directly. Move the cursor outside the fold to render it again with the updated title and tags.

![The Edit fold source pencil button in a code-fold header](docs/edit-fold-source.png)

In both views, a fold taller than the viewport gets a floating **Collapse** button at the top of the visible page, flush with the fold's right border, while an expanded fold body is visible below its scrolled-away header. In Live Preview the frame is painted on each visible body line, so its borders continue through long or virtualized folds; in Reading view the native details border is used. The floating button disappears again once its header is back in view.

![A Collapse button sits at the viewport top, flush with the fold's right border, while scrolled deep into a long fold](docs/long-fold-collapse.png)

![The floating Collapse button in Reading view while scrolled deep into a long fold](docs/reading-long-fold-collapse.png)

| Syntax | Effect |
| --- | --- |
| `<details>` | Start a fold region; collapsed by default, subject to settings |
| `<details open>` | Start a fold region expanded |
| `<summary>Title</summary>` | Fold title. Put it on its own line or directly after `<details>`. When omitted, prose and code folds display `details` in English UI or `详情` in Chinese UI |
| `</details>` | End the current fold region; must be on its own line |

Prose and code blocks use exactly the same tags. The following JSON example folds only the `checks` field:

````markdown
```json
{
  "service": "demo-api",
  "status": "ready",
  <details open>
  <summary>Health check details</summary>
  "checks": { "database": "ok", "cache": "ok", "disk": "ok" },
  </details>
  "release": "0.4.2"
}
```
````

**Initial state precedence:** an `<details open>` attribute in the source wins for both prose and code-block folds. Without `open`, the “Expand folds by default” setting applies. Plugin-managed prose folds and code-block folds keep a manual toggle state for the current session; **Restore fold state after restart** can persist those choices in plugin data. Nested folds and folds inside containers use their source attribute and are not part of that saved state.

### Settings

Open **Settings → Foldable Content**:

| Setting | Default | Description |
| --- | --- | --- |
| Expand folds by default | Off | Used by prose and code-block folds without an `open` attribute. Also controls whether **Wrap selection in a fold block** inserts `<details open>` or `<details>`. The source `open` attribute wins |
| Remember fold state for this session | On | Keeps manual prose and code-block fold choices across re-renders and view switches. When “Restore fold state after restart” is off, it resets when Obsidian restarts |
| Restore fold state after restart | Off | Requires “Remember fold state for this session”. Saves the current session's fold choices in plugin data and restores them after an Obsidian restart; when off, no fold state is written to disk |
| Show language and line count | On | Shows `bash · 11 lines`, `JSON · 9 lines`, etc. on the right of a collapsed code-fold header. Hidden when expanded so the code area stays continuous |
| Show code copy button | On | In Reading view, the block copy button copies the full code, including hidden lines. In Live Preview, the collapsed fold header's button copies only its folded content; it is hidden when expanded |
| Auto-complete the fold skeleton | On | When a line in Source mode or Live Preview contains only `<details>` or `<details open>`, complete it to a full fold with `<summary></summary>`, a blank body line, and `</details>`. The cursor lands inside the summary. Preserves indentation and attributes, and works in fenced code blocks. Turning it off disables only the automatic trigger; the **New editable fold** command remains available |
| Suggest a fold after pasting long content | On | After a paste of at least 8 lines or 500 characters, show a notice with a **Fold this** button. Clicking wraps only the newly pasted text in a fold. The generated fold is compact inside a fenced code block. Turning this off hides the offer; the command remains available |

![Foldable Content settings](docs/settings.png)

### Copy buttons and commands

- In **Reading view**, the copy button at the top-right of a code block copies the **complete code with the `<details>`, `<summary>`, and `</details>` lines removed**, not just the visible fragment.
- In **Live Preview**, the copy button on a collapsed fold header copies only the **folded code lines** (without tags or the `<summary>` line). It is hidden when the fold is expanded so the code area stays continuous. Neither folding nor copying modifies the note source.
- The command palette contains **Foldable Content: Wrap selection in a fold block** (default: ⇧⌘H on macOS, Ctrl+Shift+H on Windows/Linux). With a Markdown selection, it preserves the selection and wraps it in `<details>` / `<summary>` / `</details>`, without adding `>` to every line or putting prose inside a code fence. With no selection, it inserts a fold containing placeholder text. The default open/closed state follows the “Expand folds by default” setting.
- It also contains **Foldable Content: New editable fold** (default: ⌘H on macOS, Ctrl+H on Windows/Linux). With the cursor inside a rendered prose fold it opens that fold in the inline editor; with a text selection it makes a prose fold from the selection and opens the editor; otherwise it makes a prose fold at the cursor and opens the editor. On a standalone `<details>` or `<details open>` line it completes that line and opens the editor. This is the shortcut that goes straight to the edit view instead of leaving a raw skeleton. It works even when automatic completion is off.
- **Foldable Content: Edit the fold at the cursor** (default: ⌥⌘E on macOS, Ctrl+Alt+E on Windows/Linux) opens the inline editor for a top-level prose fold containing the cursor. In Reading view or Live Preview you can also click the labeled **Edit** button in the fold summary (see [Edit a rendered prose fold in place](#edit-a-rendered-prose-fold-in-place)).
- **Foldable Content: Paste clipboard text as a fold block** reads the clipboard when executed, wraps the current selection (or inserts at the cursor when there is no selection), and uses code-block fold tags when the insertion point is inside a fenced code block. It has no default shortcut.
- Manual fold state is never written into the note. With “Remember fold state for this session” on (default), plugin-managed prose and code folds keep toggles across re-renders; enable “Restore fold state after restart” to persist them in plugin data.
- **Foldable Content: Expand all fold regions** and **Foldable Content: Collapse all fold regions** act on every fold currently loaded in the active note, in either view. In Reading view, scroll the note if a fold has not been loaded yet.
- Reassign or clear any default in **Settings → Hotkeys** (search for **Foldable Content**). The command labels follow Obsidian's interface language; see [Keyboard shortcuts](#keyboard-shortcuts) for conflict notes.

## Demo vault

[`examples/demo-vault`](examples/demo-vault) can be opened directly as an Obsidian vault. Its `折叠示例.md` demonstrates:

- A collapsed prose fold containing lists, several bash code blocks, bold conclusions, and ordinary Markdown;
- One bash code block with only the long build log folded; the first command and the trailing exit code remain visible;
- One JSON code block that folds only the `checks` field and starts expanded with `<details open>`;
- An expanded prose fold of writing advice using the same tag syntax.

`npm run package` copies the latest build into the demo vault and regenerates both ZIP archives in `release/`.

## Feedback and bug reports

- Search [existing issues](https://github.com/y-Adrian/foldable-content/issues) before opening a new one.
- Use the [bug report form](https://github.com/y-Adrian/foldable-content/issues/new?template=bug_report.yml) for a reproducible problem. It asks for the plugin and Obsidian versions, operating system, steps, a minimal note snippet, and the view mode.
- Use the [feature request form](https://github.com/y-Adrian/foldable-content/issues/new?template=feature_request.yml) for an idea or workflow improvement.
- For a rendering issue, include screenshots, your theme, any line-number plugins, and red messages from **View → Toggle Developer Tools** if available. Never paste private notes, credentials, or access tokens.

**Settings → Foldable Content → Help and feedback** links to the same forms and to the open issue list.

## Support scope

The table below records the combinations exercised during the 0.6.x improvement work on Obsidian 1.16.2. "Supported" means the fold opens and closes in that view. Container and nested folds now receive the plugin's fold card styling and collapse from their own summary row; remembered/persisted state is limited to top-level prose and code-block folds.

![Prose folds inside a blockquote, Callout, and list in Live Preview, with list markers and indentation intact](docs/container-folds-lp.jpg)

| Placement | Reading view | Live Preview |
| --- | --- | --- |
| Top-level prose `<details>` | Supported | Supported |
| Ordinary Markdown inside a prose fold (headings, paragraphs, emphasis, links, highlights, math, lists, tasks, tables, blockquotes, callouts, images, fenced code) | Supported | Supported |
| Code-block fold markers in a top-level fenced code block | Supported | Supported |
| Code-block fold markers in a fenced code block inside a top-level prose fold | Supported | Supported |
| Prose `<details>` inside a blockquote or callout | Supported; fold card styling and summary toggle | Supported via whole-container rendering; fold card styling and summary toggle |
| Prose `<details>` inside a list item | Supported; list markers and indentation preserved; fold card styling and summary toggle | Supported via whole-list rendering; list markers and indentation preserved; fold card styling and summary toggle |
| Code-block folds inside a blockquote or callout | Supported | Supported (whole-blockquote rendering for blockquotes) |
| Code-block folds inside a list item | Supported | Supported |
| A prose `<details>` nested inside another prose fold | Supported | Supported; the outer fold is the widget and inner folds stay toggleable in its body |

Notes:

- Nested folds and folds inside containers keep Obsidian's native summary toggles for the inner element; they do not have independent remembered or persisted state. State for them follows the source `open` attribute and the default-open setting.
- In Live Preview, a blockquote, Callout, or list that contains a prose fold is rendered as one whole container block. Use the hover pencil at its top-right, or move the cursor into it, to reveal its raw source. List markers, numbering, and indentation are preserved.
- Fold tags inside HTML comments, and inside prose lines indented by four spaces (which Markdown treats as code), are ignored. Use fenced code blocks for code you want to fold so both views behave the same way.
- `<summary>` is displayed as plain text; inline HTML inside the title is not interpreted.
- In Reading view, Obsidian can leave inline Markdown inside a `<details>` in a list item literal. Use Live Preview or a top-level fold when a container fold needs rich body formatting.

## Known limitations

- **Nested folds are supported for prose only.** In Live Preview only the outer prose fold is a CodeMirror widget; inner folds are rendered inside its body. Code-block folds still recognize paired outermost tags only. Unmatched tags remain as written.
- **Container and nested folds have limited state behavior.** Live Preview renders blockquotes, Callouts, and lists containing a prose fold as whole container blocks, and blockquoted fenced code blocks containing code folds as whole blockquotes. Reading view relies on Obsidian's native `<details>` rendering before the plugin enhances it. These folds use their source `open` attribute and do not get independent remembered/persisted state.
- **Nested and container prose folds have no inline editor.** To edit them, use Source mode, or move the cursor into the container to temporarily reveal its raw source. Top-level prose folds can be edited in place from either Reading view or Live Preview.
- Code-block folds in Reading view and Live Preview are handled by a Markdown postprocessor and a CodeMirror extension respectively. Folds inside a prose fold also work. Compatibility with third-party plugins that replace the editor or renderer is not guaranteed.
- Manual fold state for top-level prose and code-block folds is kept for the current Obsidian session and is never written into notes. Enable **Restore fold state after restart** to also save those choices in plugin data (never note text). Turning that setting off stops writing fold state to disk. After a restart without it, state comes from the source tags and settings.
- Code-block fold state is keyed by file, code-block start line (or a content hash for embedded previews), and the fold's ordinal within that block. Editing code does not unexpectedly collapse the region because its text changed. However, adding or removing fold regions or moving a top-level code block may make earlier session state no longer match.
- Prose folds depend on the plugin's postprocessor and Live Preview extension. Interactive folding is not guaranteed in other Markdown renderers, exported PDFs, or Obsidian Publish, and the Markdown body may not render there the way Obsidian renders it.
- The expand/collapse-all commands only affect folds currently loaded in the active view. In Reading view, scroll through the note if sections have not yet been loaded.

## Changelog

See [CHANGELOG.md](CHANGELOG.md) for the full release history.

## Development

Requires Node.js 22+ and npm.

```bash
npm install
npm test             # 105 unit and DOM tests
npm run check        # TypeScript type check
npm run benchmark    # parser timings, reuse diagnostics, and a generous regression budget
npm run build        # writes main.js to the project root
npm run dev          # watch and rebuild incrementally; reload the plugin in Obsidian
npm run smoke:obsidian -- --port 9222  # real desktop UI checks; see below
npm run package      # build, update the demo vault, and write both ZIPs to release/
```

Project layout:

```text
src/
  core.ts            Parse shared <details> tags, scan fences, format metadata,
                     build wrapped selections, generate stable code-fold state keys
  foldDom.ts         Shared edit control and nested/prose fold enhancement
  i18n.ts            Chinese / English UI strings
  settings.ts        Settings data and settings tab
  main.ts            Reading view postprocessor, code-fold views, state, copy, and command
  livePreview.ts     CodeMirror extension for Live Preview folds and state sync
styles.css            Reading view and Live Preview styles
tests/core.test.ts    Parser, i18n, and command-helper tests
tests/settings.test.ts   Settings-data parsing tests
tests/live-preview.test.ts   Cached selection-index and multi-cursor tests
tests/fold-editor.test.ts   Inline editor targets and new-fold shortcut planning tests
tests/fold-dom.test.ts   DOM tests (happy-dom)
tests/obsidian-stub.ts   Minimal Obsidian module stub for Vitest
tests/fixtures/obsidian-smoke/   Markdown fixtures for the desktop smoke check
examples/demo-vault   Demo vault that can be opened directly
scripts/package.mjs   Dependency-free ZIP packaging script
scripts/benchmark.mjs Reproducible parser benchmark (also run in CI)
scripts/obsidian-smoke.mjs   Desktop-reading smoke check over the DevTools Protocol
scripts/make-comparison.mjs   Generate the localized before/after illustration SVGs
docs/                 README screenshots
RELEASING.md          Checklist for GitHub and Obsidian community directory releases
CHANGELOG.md          English release history
CHANGELOG.zh.md       Chinese release history
.github/workflows/ci.yml   CI: type-check, test, benchmark, build, and package
```

### Tests

`npm test` runs 105 Vitest tests: parser and helper coverage, settings-data parsing,
Live Preview selection-index tests, fold-editor target resolution and new-fold shortcut planning, and happy-dom tests for the shared fold DOM helpers.
CI runs the unit tests, the parser benchmark, the type check, the build, and the packaging
check on every push and pull request.

For the actual Obsidian UI, `npm run smoke:obsidian` drives a running desktop Obsidian over
the Chrome DevTools Protocol. It exercises 35 checks across Reading view, Live Preview,
inline editing, nested folds, container folds, blockquoted code folds, bulk commands, and the settings tab.
It creates a temporary `Foldable Smoke/` folder in the active vault and removes it when
finished, so **use a disposable vault**.

1. Run `npm run build`, then copy `main.js`, `manifest.json`, and `styles.css` into the
   test vault's `.obsidian/plugins/foldable-content/` folder.
2. Open that vault with the community plugin enabled. On macOS, start Obsidian with a
   debugging port and an isolated profile, for example:

   ```bash
   /Applications/Obsidian.app/Contents/MacOS/Obsidian \
     --remote-debugging-port=9222 --user-data-dir=/tmp/foldable-smoke-profile
   ```

3. Keep the Obsidian window visible and in front (Reading view renders lazily), then run
   `npm run smoke:obsidian -- --port 9222`. `OBSIDIAN_DEBUG_PORT` works too.

The smoke script prints each passed check and exits non-zero on the first failure. The
current suite was verified on macOS desktop with Obsidian 1.16.2; the earlier 31-check
run also passed on 1.8.7. The broader support matrix still relies on the version-specific
checks described under Support scope.

### Performance

`npm run benchmark` bundles the pure parsers with esbuild and measures a deterministic
synthetic tutorial: 1,000 prose folds (120 KB), 400 fenced blocks (239 KB), 100 blockquoted
fold containers, 100 list fold containers, and one 378 KB mixed document scanned through
`scanDocument` in a single pass. A typical combined median on the maintainer's macOS
machine is about **16 ms** (outer prose ~1.3 ms, nested prose ~1.2 ms, fences ~3.8 ms,
quoted containers ~0.4 ms, list containers ~0.3 ms, mixed single-pass ~8.6 ms). The script
fails if the combined median exceeds 250 ms; set `FOLD_BENCH_BUDGET_MS` to adjust that
budget on a slow CI runner. It also prints two diagnostics outside that budget: the
same-line **reuse guard** takes about 5 µs per edit on the 378 KB document, and a full
`scanDocument` of a 1.1 MB document takes about 30 ms. These cover parser work before
Obsidian lays out widgets, not end-to-end browser rendering time.

### Localization

All user-facing plugin text goes through `src/i18n.ts`. Use `t("中文", "English")` for
static text and `dynamicText()` for labels that depend on the current language. Do not
hard-code a single language in settings, notices, button labels, or accessibility text.
When adding or changing UI text, add a test in `tests/core.test.ts` that covers both
Chinese and English where practical.

## License

[MIT](LICENSE)
