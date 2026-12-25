# Foldable Content

[简体中文](README.zh.md) · [GitHub repository](https://github.com/y-Adrian/foldable-content) · [Report a bug](https://github.com/y-Adrian/foldable-content/issues/new?template=bug_report.yml) · [Issues](https://github.com/y-Adrian/foldable-content/issues)

**Foldable Content** is an Obsidian plugin that keeps the main thread of a tutorial short and readable. Long logs, full command output, and optional explanations can be folded away until a reader needs them. Prose and parts of code blocks use the **same `<details>` / `<summary>` tags**.

![Before and after folding a long command output in a tutorial](docs/before-after.png)

![Part of a code block folded while surrounding code stays visible](docs/demo-code-fold.png)

- **Fold prose:** write `<details>`, `<summary>Title</summary>`, and `</details>` directly in a note. No `>` prefix on every line and no outer code fence are needed. Lists, tables, math, images, callouts, and ordinary code blocks work inside.
- **Fold part of a code block:** put the same tags inside a normal fenced code block, around only the lines you want to hide. The rest of the code block remains visible; the whole block does not become a fold. Both Reading view and Live Preview are supported.
- **Complete the fold skeleton:** finish typing a line containing only `<details>` or `<details open>` in Source mode or Live Preview, and the plugin fills in `<summary></summary>`, a blank body line, and `</details>` for you. The command also has a default shortcut: ⌘H on macOS or Ctrl+H on Windows/Linux.
- **Folds in a blockquote, Callout, or list:** a prose fold placed inside one of these containers now follows the container's formatting in both views. In Live Preview the whole container is rendered from source so quote prefixes, Callout styling, list markers, and indentation stay intact; a hover pencil reveals the source.

## Installation

### Try the demo vault

1. Download and extract [the demo vault archive](release/foldable-content-demo-vault-0.5.24.zip).
2. In Obsidian, choose **Open folder as vault** and select the extracted `foldable-content-demo-vault` folder.
3. On first launch, Obsidian asks whether to trust the vault's plugins. Choose **Trust author and enable plugins**; the plugin will not run in Restricted Mode.
4. Open `折叠示例.md` (the bundled demo note) and click a fold title to expand or collapse it.

The demo vault already contains the built plugin, a sample note, and recommended settings. It opens in Reading view by default.

### Install in an existing vault

1. Close Obsidian, or make sure an existing plugin with the same ID is backed up.
2. Download and extract [the plugin archive](release/foldable-content-0.5.24.zip), then place its `foldable-content` folder at:

   ```text
   <your vault>/.obsidian/plugins/foldable-content/
   ```

   The folder should directly contain `main.js`, `manifest.json`, and `styles.css`.

3. Restart Obsidian, open **Settings → Community plugins**, turn off Restricted Mode, and enable **Foldable Content**.

Foldable Content is listed in the [Obsidian Community directory](https://community.obsidian.md/plugins/foldable-content). Install it from **Settings → Community plugins → Browse**, or open the directory page and choose **Install**.

Requires Obsidian **1.8.7 or later**. Version 0.5.24 was tested on macOS desktop with Obsidian 1.16.2, including line numbers in Live Preview and the Code Block Numbers plugin. This plugin is desktop-only.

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
- Nested folds are not supported: a second `<details>` inside a fold region is treated as ordinary content. Unclosed tags do not produce a fold region.
- In Live Preview, prose folds are rendered as clickable units. To edit the Markdown body, switch to **Source mode** (via the command palette) or move the cursor into the block's line range. The raw source is shown while the cursor is in the range and the fold is rendered again when the cursor leaves it.

**Automatic fold skeleton:** in Source mode or Live Preview, finish typing a line that contains only `<details>` or `<details open>`. The plugin expands it to the full block and places the cursor inside the empty `<summary>` so you can type the title immediately:

```markdown
<details>
<summary></summary>

</details>
```

Indentation and attributes are preserved, and the same completion works inside fenced code blocks. It does not run on inline `<details>` text or on an already completed tag. Turn it off with **Settings → Foldable Content → Auto-complete the fold skeleton**; this disables only the automatic trigger, not the command.

### Keyboard shortcuts

Two editor commands have default shortcuts:

| Command | macOS | Windows / Linux |
| --- | --- | --- |
| Foldable Content: Complete the fold skeleton | ⌘H | Ctrl+H |
| Foldable Content: Wrap selection in a fold block | ⇧⌘H | Ctrl+Shift+H |

You can change or clear a default in **Settings → Hotkeys**: search for **Foldable Content** and click the `+` next to a command to record a different key combination. Obsidian stores these bindings on your device. A custom shortcut recorded for either command takes priority over the plugin's default.

Defaults can collide with system shortcuts or other plugins. On macOS, ⌘H normally hides the app; in many editors Ctrl+H opens Find and replace. If one of these shortcuts does not trigger as expected, reassign it in that same Hotkeys screen. **Complete the fold skeleton** still works when automatic completion is off: on a standalone `<details>` or `<details open>` line it completes that line in place, with a text selection it inserts a blank skeleton in place of the selection, and with no selection it inserts a skeleton at the cursor (preserving the indentation of an empty line).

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

In both **Live Preview and Reading view**, hover an expanded fold (or any line inside its frame) to reveal a **chevron-up** button at the right of the fold header. Click it to collapse the fold; clicking the summary row itself still toggles it. Keyboard users can also focus inside an open fold to reveal the button.

In Live Preview, a code-fold header also has a pencil **Edit fold source** button, usable whether the fold is collapsed or expanded. Clicking it temporarily reveals the raw `<details>` / `<summary>` source and selects the summary title, so typing replaces the title; click the tags to edit the `<details>` attributes directly. Move the cursor outside the fold to render it again with the updated title and tags.

![The Edit fold source pencil button in a code-fold header](docs/edit-fold-source.png)

![Hovering an expanded fold reveals the Collapse button](docs/hover-collapse.png)

![Hovering an expanded fold in Reading view also reveals the Collapse button](docs/reading-hover-collapse.png)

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

**Initial state precedence:** an `<details open>` attribute in the source wins for both prose and code-block folds. Without `open`, the “Expand folds by default” setting applies. Within one Obsidian session, code-block folds can also keep a manual toggle state; manual prose toggles are not stored across views.

### Settings

Open **Settings → Foldable Content**:

| Setting | Default | Description |
| --- | --- | --- |
| Expand folds by default | Off | Used by prose and code-block folds without an `open` attribute. Also controls whether **Wrap selection in a fold block** inserts `<details open>` or `<details>`. The source `open` attribute wins |
| Remember code-fold state for this session | On | Keeps manual open/closed choices for code-block regions across re-renders and view switches. Resets when Obsidian restarts |
| Show language and line count | On | Shows `bash · 11 lines`, `JSON · 9 lines`, etc. on the right of a collapsed code-fold header. Hidden when expanded so the code area stays continuous |
| Show code copy button | On | In Reading view, the block copy button copies the full code, including hidden lines. In Live Preview, the collapsed fold header's button copies only its folded content; it is hidden when expanded |
| Auto-complete the fold skeleton | On | When a line in Source mode or Live Preview contains only `<details>` or `<details open>`, complete it to a full fold with `<summary></summary>`, a blank body line, and `</details>`. The cursor lands inside the summary. Preserves indentation and attributes, and works in fenced code blocks. Turning it off disables only the automatic trigger; the command still works |

![Foldable Content settings](docs/settings.png)

### Copy buttons and commands

- In **Reading view**, the copy button at the top-right of a code block copies the **complete code with the `<details>`, `<summary>`, and `</details>` lines removed**, not just the visible fragment.
- In **Live Preview**, the copy button on a collapsed fold header copies only the **folded code lines** (without tags or the `<summary>` line). It is hidden when the fold is expanded so the code area stays continuous. Neither folding nor copying modifies the note source.
- The command palette contains **Foldable Content: Wrap selection in a fold block** (default: ⇧⌘H on macOS, Ctrl+Shift+H on Windows/Linux). With a Markdown selection, it preserves the selection and wraps it in `<details>` / `<summary>` / `</details>`, without adding `>` to every line or putting prose inside a code fence. With no selection, it inserts a fold containing placeholder text. The default open/closed state follows the “Expand folds by default” setting.
- It also contains **Foldable Content: Complete the fold skeleton** (default: ⌘H on macOS, Ctrl+H on Windows/Linux). On a standalone `<details>` or `<details open>` line it completes that line in place; with a text selection it inserts a blank skeleton in place of the selection; otherwise it inserts a skeleton at the cursor. It works even when automatic completion is off.
- Manual prose fold state is not written to the note. Switching views or re-rendering returns to the source `open` attribute or the default setting. Only code-block fold state is remembered for the session.
- Reassign or clear either default in **Settings → Hotkeys** (search for **Foldable Content**). The command labels follow Obsidian's interface language; see [Keyboard shortcuts](#keyboard-shortcuts) for conflict notes.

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

The table below records what was actually exercised for **v0.5.24 on Obsidian 1.16.2**. "Supported" means the fold opens and closes in that view. Container folds use Obsidian's native `<details>` controls; top-level folds also get the plugin's accent frame, copy/collapse controls, and remembered state.

![Prose folds inside a blockquote, Callout, and list in Live Preview, with list markers and indentation intact](docs/container-folds-lp.jpg)

| Placement | Reading view | Live Preview |
| --- | --- | --- |
| Top-level prose `<details>` | Supported | Supported |
| Ordinary Markdown inside a prose fold (headings, paragraphs, emphasis, links, highlights, math, lists, tasks, tables, blockquotes, callouts, images, fenced code) | Supported | Supported |
| Code-block fold markers in a top-level fenced code block | Supported | Supported |
| Code-block fold markers in a fenced code block inside a top-level prose fold | Supported | Supported |
| Prose `<details>` inside a blockquote or callout | Supported via Obsidian-native `<details>` controls | Supported via whole-container rendering; native `<details>` controls |
| Prose `<details>` inside a list item | Supported via Obsidian-native `<details>` controls; list markers and indentation preserved | Supported via whole-list rendering; list markers and indentation preserved; native `<details>` controls |
| Code-block folds inside a blockquote or callout | Supported | Blockquote: not supported. Callout: supported |
| Code-block folds inside a list item | Supported | Supported |
| A `<details>` fold nested inside another fold | Not supported | Not supported |

Notes:

- **Obsidian-native `<details>`** means the element can still open and close, but does not receive the plugin's accent frame, copy/collapse controls, or fold state. Prose folds inside blockquotes, Callouts, and lists use these native controls in both views.
- In Live Preview, a blockquote, Callout, or list that contains a prose fold is rendered as one whole container block. Use the hover pencil at its top-right, or move the cursor into it, to reveal its raw source. List markers, numbering, and indentation are preserved.
- Fold tags inside HTML comments, and inside prose lines indented by four spaces (which Markdown treats as code), are ignored. Use fenced code blocks for code you want to fold so both views behave the same way.
- `<summary>` is displayed as plain text; inline HTML inside the title is not interpreted.
- Top-level prose folds remain the most feature-rich option: they get the plugin's accent frame, copy and collapse controls, and remembered state. Prose folds inside blockquotes, Callouts, and lists are supported through container rendering; see the notes above for their native-controls behavior.

## Known limitations

- **Fold regions are not nested.** Both prose and code blocks recognize paired outermost tags only. Another pair inside a fold region is treated as ordinary content, and unmatched tags remain as written.
- **Container folds use native controls and cannot be nested.** See [Support scope](#support-scope) above: prose folds inside blockquotes, Callouts, and lists render their whole container in Live Preview and preserve its formatting, but use Obsidian's native `<details>` controls without the top-level accent frame, copy button, or remembered state. Code-block folds inside a blockquote are still not supported in Live Preview; use a top-level code block or a Callout instead.
- **Live Preview prose folds are rendered from source line ranges by the plugin.** To edit prose, use Source mode, or move the cursor into the block to temporarily reveal its raw source.
- Code-block folds in Reading view and Live Preview are handled by a Markdown postprocessor and a CodeMirror extension respectively. Folds inside a prose fold also work. Compatibility with third-party plugins that replace the editor or renderer is not guaranteed.
- Manual code-fold state is kept only for the current Obsidian session and is not written to notes or settings. After a restart, state comes from the source tags and settings. Manual prose fold state is not stored by the plugin.
- Code-block fold state is keyed by file, code-block start line (or a content hash for embedded previews), and the fold's ordinal within that block. Editing code does not unexpectedly collapse the region because its text changed. However, adding or removing fold regions or moving a top-level code block may make earlier session state no longer match.
- Prose folds depend on the plugin's postprocessor and Live Preview extension. Interactive folding is not guaranteed in other Markdown renderers, exported PDFs, or Obsidian Publish, and the Markdown body may not render there the way Obsidian renders it.
- There is currently no “expand all / collapse all” command, and per-note open state is not saved across restarts.

## Changelog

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

## Development

Requires Node.js 22+ and npm.

```bash
npm install
npm test             # 54 unit tests
npm run check        # TypeScript type check
npm run build        # writes main.js to the project root
npm run dev          # watch and rebuild incrementally; reload the plugin in Obsidian
npm run package      # build, update the demo vault, and write both ZIPs to release/
```

Project layout:

```text
src/
  core.ts            Parse shared <details> tags, scan fences, format metadata,
                     build wrapped selections, generate stable code-fold state keys
  i18n.ts            Chinese / English UI strings
  settings.ts        Settings data and settings tab
  main.ts            Reading view postprocessor, code-fold views, state, copy, and command
  livePreview.ts     CodeMirror extension for Live Preview folds and state sync
styles.css            Reading view and Live Preview styles
tests/core.test.ts    Unit tests
examples/demo-vault   Demo vault that can be opened directly
scripts/package.mjs   Dependency-free ZIP packaging script
scripts/make-comparison.mjs   Generate the localized before/after illustration SVGs
docs/                 README screenshots
RELEASING.md          Checklist for GitHub and Obsidian community directory releases
```

### Localization

All user-facing plugin text goes through `src/i18n.ts`. Use `t("中文", "English")` for
static text and `dynamicText()` for labels that depend on the current language. Do not
hard-code a single language in settings, notices, button labels, or accessibility text.
When adding or changing UI text, add a test in `tests/core.test.ts` that covers both
Chinese and English where practical.

## License

[MIT](LICENSE)
