import {
  MarkdownView,
  MarkdownPostProcessorContext,
  MarkdownRenderChild,
  Notice,
  Plugin,
  loadPrism,
  setIcon,
} from "obsidian";
import type { Editor } from "obsidian";
import type { EditorView } from "@codemirror/view";
import {
  buildFoldSnippet,
  detailsSkeleton,
  findPastedRange,
  formatMeta,
  isLineInFencedCode,
  isolateFoldInsertion,
  makeCodeFoldKey,
  makeProseFoldKey,
  normaliseCodeSource,
  normaliseLanguage,
  parseCodeBlock,
  scanFencedCodeBlocks,
  scanProseFolds,
  shouldSuggestFoldForPaste,
  skeletonCursorPosition,
  type CodeBlockPart,
  type ScannedProseFold,
} from "./core";
import {
  defaultTitle,
  dynamicText,
  getUiLanguage,
  t,
} from "./i18n";
import { addFoldCollapseControl, enhanceNestedProseFolds } from "./foldDom";
import { resolveFoldEditorTarget } from "./foldEditor";
import { LivePreviewController } from "./livePreview";
import { VisualFoldEditorModal } from "./visualFoldEditor";
import {
  DEFAULT_SETTINGS,
  FoldableDetailsSettingTab,
  readStoredFoldStates,
  readStoredSettings,
  type FoldableDetailsSettings,
} from "./settings";

const CODE_BLOCK_POSTPROCESSOR_ORDER = 100;
const DETAILS_POSTPROCESSOR_ORDER = 200;

type PrismTokenContent = string | PrismToken | PrismTokenContent[];

interface PrismToken {
  type: string;
  content: PrismTokenContent;
  alias?: string | string[];
}

interface PrismApi {
  languages: Record<string, unknown>;
  tokenize(text: string, grammar: unknown): PrismTokenContent[];
}

function isPrismApi(value: unknown): value is PrismApi {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.tokenize === "function" &&
    typeof record.languages === "object" &&
    record.languages !== null
  );
}

function appendPrismTokens(parent: HTMLElement, content: PrismTokenContent): void {
  if (typeof content === "string") {
    parent.appendText(content);
    return;
  }
  if (Array.isArray(content)) {
    for (const part of content) appendPrismTokens(parent, part);
    return;
  }
  const classes = ["token", content.type];
  if (typeof content.alias === "string") classes.push(content.alias);
  else if (Array.isArray(content.alias)) classes.push(...content.alias);
  const span = parent.createSpan({ cls: classes });
  appendPrismTokens(span, content.content);
}

interface ReadingFoldState {
  ctx: MarkdownPostProcessorContext;
  el: HTMLElement;
  text: string | null;
  /** Parsed prose folds for `specCache.text`; invalidated by document text. */
  specCache: { text: string; specs: ScannedProseFold[] } | null;
  timer: number | null;
  observer: MutationObserver;
  retries: number;
}

export default class FoldableDetailsPlugin extends Plugin {
  override settings: FoldableDetailsSettings = { ...DEFAULT_SETTINGS };

  private readonly openStates = new Map<string, boolean>();
  private readonly views = new Set<CodeBlockView>();
  private livePreview!: LivePreviewController;
  private syncTimer: number | null = null;
  private readonly readingFoldStates = new Map<HTMLElement, ReadingFoldState>();
  private readingViewRefreshTimer: number | null = null;
  private readonly readingViewRefreshAttempts = new WeakMap<MarkdownView, number>();
  private readingFoldOverlay: HTMLButtonElement | null = null;
  private readingFoldOverlayDetails: HTMLDetailsElement | null = null;
  private readingFoldOverlayFrame: number | null = null;

  override async onload(): Promise<void> {
    await this.loadSettings();

    // A high order lets Obsidian's built-in postprocessors run first. Their
    // native copy buttons are replaced together with the original <pre>.
    this.registerMarkdownPostProcessor(
      (el, ctx) => this.processCodeBlocks(el, ctx),
      CODE_BLOCK_POSTPROCESSOR_ORDER,
    );
    this.registerMarkdownPostProcessor(
      (el, ctx) => this.scheduleReadingFolds(el, ctx),
      DETAILS_POSTPROCESSOR_ORDER,
    );
    this.initializeReadingFoldOverlay();
    this.livePreview = new LivePreviewController(this);
    this.registerEditorExtension(this.livePreview.extension);
    this.registerEvent(
      this.app.workspace.on("layout-change", () => {
        this.scheduleStateSync();
        this.scheduleReadingViewRefresh();
        this.scheduleReadingFoldOverlayRefresh();
      }),
    );
    this.registerEvent(
      this.app.workspace.on("active-leaf-change", () => {
        this.scheduleStateSync();
        this.scheduleReadingViewRefresh();
        this.scheduleReadingFoldOverlayRefresh();
      }),
    );
    // Opening another note in the same Reading leaf reuses its sizer without
    // necessarily invoking top-level postprocessors again. Rebuild that view
    // so folds from the previous note cannot be applied to the new content.
    this.registerEvent(
      this.app.workspace.on("file-open", () => {
        this.scheduleStateSync();
        this.scheduleReadingViewRefresh();
        this.scheduleReadingFoldOverlayRefresh();
      }),
    );
    this.registerEvent(
      this.app.workspace.on("editor-paste", (evt, editor) => {
        if (evt.defaultPrevented || !this.settings.suggestFoldOnPaste) return;
        const clipboardText = evt.clipboardData?.getData("text/plain") ?? "";
        if (!shouldSuggestFoldForPaste(clipboardText)) return;

        const beforeValue = editor.getValue();
        const fromOffset = editor.posToOffset(editor.getCursor("from"));
        const filePath = this.app.workspace.getActiveFile()?.path ?? null;
        // Let Obsidian's default paste finish before measuring what changed.
        window.setTimeout(() => {
          if (this.app.workspace.getActiveFile()?.path !== filePath) return;
          this.offerPasteFold(editor, clipboardText, beforeValue, fromOffset);
        }, 0);
      }),
    );

    // Enabling a community plugin does not re-render a preview that is already
    // on screen. Once the workspace is ready, render mounted reading views
    // again so code blocks pick up the new Markdown postprocessor immediately.
    this.app.workspace.onLayoutReady(() => {
      this.rerenderReadingViews();
      this.scheduleReadingViewRefresh();
      this.scheduleReadingFoldOverlayRefresh();
    });

    this.addSettingTab(new FoldableDetailsSettingTab(this.app, this));

    this.addCommand({
      id: "wrap-selection-in-fold",
      name: t("将选中内容包进折叠块", "Wrap selection in a fold block"),
      // Obsidian's Mod is Command on macOS and Ctrl on Windows/Linux. A
      // custom binding in Settings -> Hotkeys always takes precedence over
      // these defaults.
      hotkeys: [{ modifiers: ["Mod", "Shift"], key: "h" }],
      editorCallback: (editor) => {
        const selection = editor.getSelection();
        const snippet = buildFoldSnippet(selection, defaultTitle("fold"), {
          placeholder: dynamicText().placeholder,
          initialOpen: this.settings.defaultOpen,
        });
        editor.replaceSelection(snippet);
      },
    });

    this.addCommand({
      id: "paste-clipboard-as-fold",
      name: t(
        "将剪贴板内容粘贴为折叠块",
        "Paste clipboard text as a fold block",
      ),
      editorCallback: async (editor) => {
        let clipboardText: string;
        try {
          clipboardText = await navigator.clipboard.readText();
        } catch {
          new Notice(
            t(
              "无法读取剪贴板，请在系统设置中允许 Obsidian 访问剪贴板。",
              "Could not read the clipboard. Allow Obsidian to access the clipboard in your system settings.",
            ),
          );
          return;
        }
        if (clipboardText.trim().length === 0) {
          new Notice(
            t("剪贴板里没有可插入的文本。", "There is no text on the clipboard to insert."),
          );
          return;
        }

        const value = editor.getValue();
        const start = editor.posToOffset(editor.getCursor("from"));
        const end = editor.posToOffset(editor.getCursor("to"));
        this.replaceRangeWithFold(editor, clipboardText, start, end, value);
      },
    });

    this.addCommand({
      id: "complete-fold-skeleton",
      name: t("补全折叠框架", "Complete the fold skeleton"),
      hotkeys: [{ modifiers: ["Mod"], key: "h" }],
      editorCallback: (editor) => {
        const cursor = editor.getCursor();
        const line = editor.getLine(cursor.line);
        const openingTag = this.settings.defaultOpen ? "<details open>" : "<details>";

        if (editor.somethingSelected()) {
          const snippet = detailsSkeleton(openingTag);
          if (!snippet) return;
          const selectionStart = editor.getCursor("from");
          editor.replaceSelection(snippet.text);
          editor.setCursor(skeletonCursorPosition(snippet, selectionStart.line));
          return;
        }

        // If the cursor is on a standalone opener, complete that line in place
        // (including its indentation and attributes).
        const completion = detailsSkeleton(line);
        if (completion) {
          editor.replaceRange(
            completion.text,
            { line: cursor.line, ch: 0 },
            { line: cursor.line, ch: line.length },
          );
          editor.setCursor(skeletonCursorPosition(completion, cursor.line));
          return;
        }

        // Otherwise insert a fresh skeleton at the cursor. On an empty line,
        // keep that line's indentation on every generated line.
        const emptyLine = line.trim().length === 0;
        const indent = emptyLine ? (/^[ \t]*/.exec(line)?.[0] ?? "") : "";
        const snippet = detailsSkeleton(`${indent}${openingTag}`);
        if (!snippet) return;
        if (emptyLine) {
          editor.replaceRange(
            snippet.text,
            { line: cursor.line, ch: 0 },
            { line: cursor.line, ch: line.length },
          );
        } else {
          editor.replaceSelection(snippet.text);
        }
        editor.setCursor(skeletonCursorPosition(snippet, cursor.line));
      },
    });

    this.addCommand({
      id: "open-visual-fold-editor",
      name: t("可视化编辑折叠", "Edit fold visually"),
      hotkeys: [{ modifiers: ["Mod", "Alt"], key: "e" }],
      editorCallback: (editor) => {
        const source = editor.getValue();
        const from = editor.posToOffset(editor.getCursor("from"));
        const to = editor.posToOffset(editor.getCursor("to"));
        const target = resolveFoldEditorTarget(source, from, to, {
          defaultOpen: this.settings.defaultOpen,
          proseDefaultTitle: defaultTitle("fold"),
          codeDefaultTitle: defaultTitle("fold-code"),
        });
        new VisualFoldEditorModal(this.app, {
          target,
          sourcePath: this.app.workspace.getActiveFile()?.path ?? "",
          onSave: (markdown) => {
            editor.replaceRange(
              markdown,
              editor.offsetToPos(target.from),
              editor.offsetToPos(target.to),
            );
            // Leave the caret after the closing tag so Live Preview shows the
            // saved fold as a card rather than opening it for raw editing.
            const endPosition = editor.offsetToPos(target.from + markdown.length);
            let cursorLine = endPosition.line;
            if (
              endPosition.ch === editor.getLine(endPosition.line).length &&
              cursorLine < editor.lastLine()
            ) {
              cursorLine += 1;
            }
            // If the edited fold lives inside a fenced code block, place the
            // caret after that whole block. Otherwise Obsidian keeps the code
            // block in its raw editing style just because the caret is inside.
            const afterSource = editor.getValue();
            const enclosing = scanFencedCodeBlocks(afterSource).find(
              (block) => cursorLine >= block.openLine && cursorLine <= block.closeLine,
            );
            if (enclosing) cursorLine = Math.min(enclosing.closeLine + 1, editor.lastLine());
            editor.setCursor({ line: cursorLine, ch: 0 });
            editor.focus();
          },
        }).open();
      },
    });

    this.addCommand({
      id: "expand-all-folds",
      name: t("展开全部折叠区域", "Expand all fold regions"),
      callback: () => this.setAllFolds(true),
    });

    this.addCommand({
      id: "collapse-all-folds",
      name: t("折叠全部折叠区域", "Collapse all fold regions"),
      callback: () => this.setAllFolds(false),
    });
  }

  /**
   * After a normal paste, offer a one-click way to fold the newly inserted
   * text. Nothing in the note is changed until the user clicks the prompt.
   */
  private offerPasteFold(
    editor: Editor,
    clipboardText: string,
    beforeValue: string,
    fromOffset: number,
  ): void {
    const afterValue = editor.getValue();
    if (afterValue === beforeValue) return;

    const normalisedClipboard = clipboardText.replace(/\r\n?/g, "\n");
    const seeded =
      afterValue.slice(fromOffset, fromOffset + normalisedClipboard.length) ===
      normalisedClipboard
        ? { start: fromOffset, end: fromOffset + normalisedClipboard.length }
        : findPastedRange(beforeValue, afterValue);
    if (!seeded) return;

    const pastedText = afterValue.slice(seeded.start, seeded.end);
    if (!shouldSuggestFoldForPaste(pastedText)) return;

    const fragment = document.createDocumentFragment();
    const wrapper = document.createElement("div");
    wrapper.className = "fd-paste-fold-prompt";
    const message = document.createElement("span");
    message.textContent = t("已粘贴长内容。", "Long text pasted.");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "fd-paste-fold";
    button.textContent = t("折叠这段", "Fold this");
    wrapper.append(message, button);
    fragment.append(wrapper);

    const notice = new Notice(fragment, 12000);
    button.addEventListener("click", () => {
      if (editor.getValue() !== afterValue) {
        notice.hide();
        new Notice(
          t(
            "内容已变化，未插入折叠块。",
            "The note changed, so the fold was not inserted.",
          ),
          4000,
        );
        return;
      }
      notice.hide();
      this.replaceRangeWithFold(
        editor,
        pastedText,
        seeded.start,
        seeded.end,
        afterValue,
      );
    });
  }

  /**
   * Insert clipboard/selected text as a fold. Text pasted while already inside
   * a fenced code block becomes a code fold, without adding a blank body line.
   */
  private replaceRangeWithFold(
    editor: Editor,
    text: string,
    start: number,
    end: number,
    value: string,
  ): void {
    const line = value.slice(0, start).split("\n").length - 1;
    const inCode = isLineInFencedCode(value, line);
    const snippet = buildFoldSnippet(text, t("粘贴内容", "Pasted content"), {
      initialOpen: this.settings.defaultOpen,
      blankAfterSummary: !inCode,
    });
    const before = value.slice(0, start);
    const after = value.slice(end);
    const insertion = isolateFoldInsertion(snippet, before, after);

    editor.replaceRange(
      insertion,
      editor.offsetToPos(start),
      editor.offsetToPos(end),
    );
    new Notice(t("已插入折叠块。", "Fold block inserted."), 2000);
  }

  private setAllFolds(open: boolean): void {
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (!view) return;

    if (view.getMode() === "preview") {
      const preview = view.containerEl.querySelector<HTMLElement>(
        ".markdown-preview-view",
      );
      if (!preview) return;
      for (const details of Array.from(
        preview.querySelectorAll<HTMLDetailsElement>("details"),
      )) {
        details.open = open;
      }
      return;
    }

    const editorView = (
      view as unknown as { editor?: { cm?: EditorView } }
    ).editor?.cm;
    if (editorView) this.livePreview.setAllFolds(editorView, open);
  }

  async loadSettings(): Promise<void> {
    const stored: unknown = await this.loadData();
    this.settings = { ...DEFAULT_SETTINGS, ...readStoredSettings(stored) };
    this.openStates.clear();
    if (this.settings.persistState) {
      for (const [key, value] of Object.entries(readStoredFoldStates(stored))) {
        this.openStates.set(key, value);
      }
    }
  }

  async saveSettings(): Promise<void> {
    const stored: Record<string, unknown> = { ...this.settings };
    if (this.settings.persistState) {
      stored.foldStates = Object.fromEntries(this.openStates);
    }
    await this.saveData(stored);
  }

  /**
   * Reading view and Live Preview keep separate DOM/editor instances for the
   * same note. Switching them (or moving between panes) fires a workspace
   * event, without changing either instance, so re-read session state here.
   */
  private scheduleStateSync(): void {
    if (this.syncTimer !== null) window.clearTimeout(this.syncTimer);
    this.syncTimer = window.setTimeout(() => {
      this.syncTimer = null;
      if (this.settings.rememberState) {
        for (const view of Array.from(this.views)) view.applySettings();
      }
      this.livePreview?.syncEditors();
    }, 30);
  }

  override onunload(): void {
    if (this.syncTimer !== null) window.clearTimeout(this.syncTimer);
    this.syncTimer = null;
    if (this.readingViewRefreshTimer !== null) {
      window.clearTimeout(this.readingViewRefreshTimer);
    }
    this.readingViewRefreshTimer = null;
    if (this.readingFoldOverlayFrame !== null) {
      window.cancelAnimationFrame(this.readingFoldOverlayFrame);
    }
    this.readingFoldOverlayFrame = null;
    this.readingFoldOverlay?.remove();
    this.readingFoldOverlay = null;
    this.readingFoldOverlayDetails = null;
    for (const state of this.readingFoldStates.values()) {
      state.observer.disconnect();
      if (state.timer !== null) window.clearTimeout(state.timer);
    }
    this.readingFoldStates.clear();
  }

  /**
   * Obsidian splits raw `<details>` markup across sibling blocks: the summary
   * is in one wrapper and the Markdown body follows as separate siblings.
   * Use the source line numbers of those wrappers to rebuild a foldable
   * `<details>` around the already-rendered siblings.
   */
  private scheduleReadingFolds(
    el: HTMLElement,
    ctx: MarkdownPostProcessorContext,
  ): void {
    // MarkdownRenderer calls this postprocessor again for HTML rendered inside
    // our own prose widgets. Those elements have no reading-view section
    // geometry, so do not attach another reader state to them.
    if (el.closest(".fd-prose-content, .fd-lp-prose, .fd-lp-container")) return;

    let text: string | undefined;
    try {
      text = ctx.getSectionInfo(el)?.text;
    } catch {
      // Section geometry can be temporarily unavailable during startup. The
      // queued reflow retries before giving up.
    }
    if (text && !/<details\b/i.test(text)) return;

    const sizer =
      el.closest<HTMLElement>(".markdown-preview-sizer") ?? el.parentElement;
    if (!sizer) return;

    // Reading view adds sections lazily while scrolling. Keep looking at the
    // sizer so that body blocks rendered after the opening tag are moved
    // into the existing details element as soon as they appear.
    let state = this.readingFoldStates.get(sizer);
    if (!state) {
      const observer = new MutationObserver(() => {
        this.queueReadingReflow(sizer, state!);
      });
      state = {
        ctx,
        el,
        text: text ?? null,
        specCache: null,
        timer: null,
        observer,
        retries: 0,
      };
      observer.observe(sizer, { childList: true });
      this.readingFoldStates.set(sizer, state);
    }
    state.ctx = ctx;
    state.el = el;
    if (text) state.text = text;
    this.queueReadingReflow(sizer, state);
  }

  private queueReadingReflow(
    sizer: HTMLElement,
    state: ReadingFoldState,
  ): void {
    if (state.timer !== null) return;
    state.timer = window.setTimeout(() => {
      state.timer = null;
      if (!sizer.isConnected) {
        state.observer.disconnect();
        this.readingFoldStates.delete(sizer);
        return;
      }
      if (!state.text) {
        try {
          state.text = state.ctx.getSectionInfo(state.el)?.text ?? null;
        } catch {
          // Keep retrying briefly below.
        }
        if (!state.text) {
          if (state.retries < 30) {
            state.retries += 1;
            this.queueReadingReflowAfter(sizer, state, 100);
          }
          return;
        }
      }
      try {
        this.reflowReadingFolds(sizer, state);
      } catch {
        // Leave the ordinary rendered blocks untouched if a custom renderer
        // does not expose stable section geometry.
      }
    }, 0);
  }

  private queueReadingReflowAfter(
    sizer: HTMLElement,
    state: ReadingFoldState,
    delay: number,
  ): void {
    state.timer = window.setTimeout(() => {
      state.timer = null;
      if (!sizer.isConnected) {
        state.observer.disconnect();
        this.readingFoldStates.delete(sizer);
        return;
      }
      if (!state.text) {
        try {
          state.text = state.ctx.getSectionInfo(state.el)?.text ?? null;
        } catch {
          // Keep retrying briefly below.
        }
      }
      if (!state.text) {
        if (state.retries < 30) {
          state.retries += 1;
          this.queueReadingReflowAfter(sizer, state, 100);
        }
        return;
      }
      try {
        this.reflowReadingFolds(sizer, state);
      } catch {
        // Leave the ordinary rendered blocks untouched if a custom renderer
        // does not expose stable section geometry.
      }
    }, delay);
  }

  private reflowReadingFolds(
    sizer: HTMLElement,
    state: ReadingFoldState,
  ): void {
    const documentText = state.text ?? "";
    let cachedSpecs = state.specCache;
    if (!cachedSpecs || cachedSpecs.text !== documentText) {
      cachedSpecs = {
        text: documentText,
        specs: scanProseFolds(documentText, defaultTitle("fold"), true),
      };
      state.specCache = cachedSpecs;
    }

    // Reading view rebuilds folds bottom-up from the rendered sibling blocks.
    // Include nested ranges so inner folds receive the same content grouping
    // and state handling as top-level ones; Live Preview deliberately keeps
    // only the outer range because its replacements cannot overlap.
    const specs = cachedSpecs.specs;
    const ctx = state.ctx;
    if (specs.length === 0) {
      // Obsidian renders a prose fold inside a blockquote, Callout, or list
      // natively. It is not a direct child of the preview sizer, so there is
      // no wrapper to rebuild here; still give it the shared fold affordances.
      enhanceNestedProseFolds(sizer);
      return;
    }

    const children = Array.from(sizer.children).filter(
      (child): child is HTMLElement => child.instanceOf(HTMLElement),
    );
    const lineStarts = new Map<HTMLElement, number>();
    const wrapperByLine = new Map<number, HTMLElement>();
    for (const child of children) {
      try {
        const info = ctx.getSectionInfo(child);
        if (info) {
          lineStarts.set(child, info.lineStart);
          if (!wrapperByLine.has(info.lineStart)) {
            wrapperByLine.set(info.lineStart, child);
          }
        }
      } catch {
        // Ignore chrome or content inserted by another renderer.
      }
    }
    // A reflow can run several times while Obsidian lazily mounts sections.
    // Index existing folds once instead of querying the whole sizer per spec.
    const detailsByKey = new Map<string, HTMLDetailsElement[]>();
    for (const details of Array.from(
      sizer.querySelectorAll<HTMLDetailsElement>("details.fd-prose"),
    )) {
      const foldKey = details.dataset.fdKey;
      if (!foldKey) continue;
      const existing = detailsByKey.get(foldKey);
      if (existing) existing.push(details);
      else detailsByKey.set(foldKey, [details]);
    }

    // Process from the bottom up so removing a later fold never invalidates a
    // sibling that an earlier fold still needs.
    const ordered = [...specs].sort((a, b) => b.openLine - a.openLine);
    for (const spec of ordered) {
      const wrapper = wrapperByLine.get(spec.openLine);
      if (!wrapper) continue;
      const stateKey = makeProseFoldKey(ctx.sourcePath, spec.openLine);

      // Obsidian can finish rendering another batch of sections after an
      // earlier reflow already rebuilt the same fold. The late wrapper has no
      // body of its own (the real content was already moved into the original
      // fold), so discard it instead of creating a duplicate fold.
      const siblingFold = detailsByKey.get(stateKey)?.find(
        (candidate) =>
          candidate.dataset.fdKey === stateKey && !wrapper.contains(candidate),
      );
      if (siblingFold) {
        wrapper.remove();
        continue;
      }

      const existing = wrapper.querySelector<HTMLDetailsElement>(
        ":scope > details.fd-prose",
      );
      let details = existing;
      let content = existing?.querySelector<HTMLElement>(
        ":scope > .fd-prose-content",
      ) ?? null;
      if (!details || !content) {
        details = createEl("details", { cls: "fd-prose fd-reading-prose" });
        details.dataset.fdProseBound = "true";
        details.dataset.fdExplicit =
          spec.explicitOpen === null ? "" : String(spec.explicitOpen);
        details.dataset.fdKey = stateKey;
        details.open =
          this.getRememberedState(stateKey) ??
          spec.explicitOpen ??
          this.settings.defaultOpen;
        details.dataset.fdLastObserved = String(details.open);
        details.createEl("summary", {
          cls: "fd-prose-summary",
          text: spec.title,
        });
        addFoldCollapseControl(details, spec.title);
        content = details.createDiv({ cls: "fd-prose-content markdown-rendered" });

        // Reuse Obsidian's rendered DOM (including code-block fold views) by
        // moving the sibling contents into the new details body.
        wrapper.empty();
        wrapper.appendChild(details);
      }

      // Reading view is reused when switching notes. Re-read the state of the
      // same fold and ignore the synthetic toggle events that assignment can
      // produce, so a settings change or pane switch cannot look like a click.
      const foldKey = details.dataset.fdKey;
      if (foldKey) {
        const remembered = this.getRememberedState(foldKey);
        if (remembered !== undefined && details.open !== remembered) {
          details.dataset.fdLastObserved = String(remembered);
          details.open = remembered;
        }
        if (!details.dataset.fdStateBound) {
          details.dataset.fdStateBound = "true";
          this.registerDomEvent(details, "toggle", () => {
            if (details.open === (details.dataset.fdLastObserved === "true")) {
              return;
            }
            details.dataset.fdLastObserved = String(details.open);
            this.rememberState(foldKey, details.open);
          });
        }
      }

      // Obsidian can finish rendering a native <details> within this wrapper
      // after an earlier reflow. The plugin already owns the summary and body
      // here, so discard that stale native fragment to avoid a duplicate.
      for (const child of Array.from(wrapper.children)) {
        if (child !== details) child.remove();
      }

      let next = wrapper.nextElementSibling as HTMLElement | null;
      while (next) {
        const lineStart = lineStarts.get(next);
        if (lineStart === undefined || lineStart >= spec.closeLine) break;
        const following = next.nextElementSibling as HTMLElement | null;
        while (next.firstChild) content.appendChild(next.firstChild);
        next.remove();
        next = following;
      }
      if (next && lineStarts.get(next) === spec.closeLine) next.remove();
    }
    // Also cover native folds that live inside another rendered container
    // (blockquote, Callout, list item) and therefore never matched a sizer
    // wrapper above.
    enhanceNestedProseFolds(sizer);
    this.scheduleReadingFoldOverlayRefresh();
  }

  private processCodeBlocks(
    el: HTMLElement,
    ctx: MarkdownPostProcessorContext,
  ): void {
    const candidates = Array.from(el.querySelectorAll<HTMLElement>("pre > code"));

    for (const codeEl of candidates) {
      const pre = codeEl.parentElement;
      if (!pre || pre.closest(".fd-code-block")) continue;

      const source = normaliseCodeSource(codeEl.textContent ?? "");
      const parsed = parseCodeBlock(source, defaultTitle("fold-code"));
      if (!parsed.hasFold) continue;

      const language = readCodeLanguage(pre, codeEl);
      let lineStart: number | null = null;
      try {
        lineStart = ctx.getSectionInfo(pre)?.lineStart ?? null;
      } catch {
        // Embedded previews and a few custom renderers do not provide section
        // geometry. The source hash still gives the block a stable session key.
      }

      const wrapper = pre.createDiv({ cls: "fd-code-block" });
      pre.replaceWith(wrapper);
      ctx.addChild(
        new CodeBlockView(
          wrapper,
          this,
          parsed.parts,
          parsed.cleanedSource,
          language,
          lineStart,
          ctx.sourcePath,
        ),
      );
    }
  }

  registerCodeView(view: CodeBlockView): void {
    this.views.add(view);
  }

  unregisterCodeView(view: CodeBlockView): void {
    this.views.delete(view);
  }

  getRememberedState(key: string): boolean | undefined {
    return this.settings.rememberState ? this.openStates.get(key) : undefined;
  }

  rememberState(key: string, open: boolean): void {
    if (!this.settings.rememberState) return;
    this.openStates.set(key, open);
    if (this.settings.persistState) void this.saveSettings();
  }

  clearRememberedState(): void {
    this.openStates.clear();
    if (this.settings.persistState) void this.saveSettings();
  }

  private initializeReadingFoldOverlay(): void {
    if (this.readingFoldOverlay) return;

    const button = document.body.createEl("button", {
      cls: "fd-reading-fold-collapse-floating",
      attr: { type: "button" },
    });
    setIcon(button, "chevron-up");
    button.createSpan({ text: dynamicText().collapseFold });
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      const details = this.readingFoldOverlayDetails;
      if (details) details.open = false;
      this.scheduleReadingFoldOverlayRefresh();
    });
    this.readingFoldOverlay = button;

    const refresh = (): void => this.scheduleReadingFoldOverlayRefresh();
    this.registerDomEvent(document, "scroll", refresh, {
      capture: true,
      passive: true,
    });
    this.registerDomEvent(window, "resize", refresh, { passive: true });
    // `toggle` does not bubble, but a capture listener still sees every
    // Reading-view <details> change made by its native summary.
    this.registerDomEvent(document, "toggle", refresh, true);
  }

  private scheduleReadingFoldOverlayRefresh(): void {
    if (this.readingFoldOverlayFrame !== null) return;
    this.readingFoldOverlayFrame = window.requestAnimationFrame(() => {
      this.readingFoldOverlayFrame = null;
      this.refreshReadingFoldOverlay();
    });
  }

  /**
   * If a long Reading-view fold's header has scrolled out while its body is
   * still in view, keep one quick Collapse control at the top of that view.
   * The native summary remains the comparison path whenever it is visible.
   */
  private refreshReadingFoldOverlay(): void {
    const button = this.readingFoldOverlay;
    if (!button) return;

    let target: HTMLDetailsElement | null = null;
    let targetRect: DOMRect | null = null;
    let viewTop = 0;
    for (const view of Array.from(
      document.querySelectorAll<HTMLElement>(".markdown-preview-view"),
    )) {
      const viewRect = view.getBoundingClientRect();
      if (viewRect.width <= 0 || viewRect.height <= 0) continue;
      for (const details of Array.from(
        view.querySelectorAll<HTMLDetailsElement>(
          "details.fd-code-fold[open], details.fd-reading-prose[open]",
        ),
      )) {
        const summary = details.querySelector<HTMLElement>(":scope > summary");
        if (!summary) continue;
        const summaryRect = summary.getBoundingClientRect();
        const detailsRect = details.getBoundingClientRect();
        if (
          summaryRect.bottom <= viewRect.top + 6 &&
          detailsRect.top < viewRect.bottom - 6 &&
          detailsRect.bottom > viewRect.top + 6
        ) {
          target = details;
          targetRect = detailsRect;
          viewTop = viewRect.top;
          break;
        }
      }
      if (target) break;
    }

    this.readingFoldOverlayDetails = target;
    if (target && targetRect) {
      button.style.top = `${Math.max(0, viewTop + 6)}px`;
      button.style.right = `${Math.max(0, window.innerWidth - targetRect.right)}px`;
      button.querySelector("span")?.setText(dynamicText().collapseFold);
      button.setAttribute("aria-label", dynamicText().collapseFold);
      button.addClass("is-visible");
      button.tabIndex = 0;
    } else {
      button.removeClass("is-visible");
      button.tabIndex = -1;
    }
  }

  private rerenderReadingViews(): void {
    this.app.workspace.iterateAllLeaves((leaf) => {
      const view = leaf.view;
      if (view instanceof MarkdownView && view.getMode() === "preview") {
        view.previewMode.rerender(true);
      }
    });
  }

  /**
   * On a cold start, Obsidian can run the first reading-view render before a
   * usable postprocessor section context exists. Schedule one bounded rerender
   * after the layout has settled; the reading-fold observer then takes over
   * for sections that are added lazily while scrolling.
   */
  private scheduleReadingViewRefresh(): void {
    if (this.readingViewRefreshTimer !== null) return;
    this.readingViewRefreshTimer = window.setTimeout(() => {
      this.readingViewRefreshTimer = null;
      this.ensureReadingViews();
    }, 300);
  }

  private ensureReadingViews(): void {
    let rerendered = false;
    this.app.workspace.iterateAllLeaves((leaf) => {
      const view = leaf.view;
      if (!(view instanceof MarkdownView) || view.getMode() !== "preview") return;
      let text: string;
      try {
        text = view.getViewData();
      } catch {
        return;
      }
      const preview = view.containerEl.querySelector(".markdown-preview-view");
      if (!preview) return;

      const sizer = preview.querySelector<HTMLElement>(
        ".markdown-preview-sizer",
      );
      const state = sizer ? this.readingFoldStates.get(sizer) : undefined;
      if (
        sizer &&
        state &&
        view.file &&
        state.ctx.sourcePath !== view.file.path
      ) {
        if (state.timer !== null) window.clearTimeout(state.timer);
        state.observer.disconnect();
        this.readingFoldStates.delete(sizer);
        this.readingViewRefreshAttempts.delete(view);
        view.previewMode.rerender(true);
        rerendered = true;
        return;
      }

      if (scanProseFolds(text, defaultTitle("fold")).length === 0) return;
      if (preview.querySelector("details.fd-prose")) return;
      const attempts = this.readingViewRefreshAttempts.get(view) ?? 0;
      if (attempts >= 3) return;
      this.readingViewRefreshAttempts.set(view, attempts + 1);
      view.previewMode.rerender(true);
      rerendered = true;
    });
    if (rerendered) this.scheduleReadingViewRefresh();
  }

  /** Apply changed settings to every folded region currently mounted. */
  refreshPreviews(): void {
    if (!this.settings.rememberState) {
      this.clearRememberedState();
    }
    for (const view of Array.from(this.views)) {
      view.applySettings();
    }
    for (const details of Array.from(
      document.querySelectorAll<HTMLDetailsElement>(
        "details.fd-reading-prose",
      ),
    )) {
      const stateKey = details.dataset.fdKey;
      if (!stateKey) continue;
      const remembered = this.getRememberedState(stateKey);
      const explicit = details.dataset.fdExplicit;
      const next =
        remembered ??
        (explicit === "" || explicit === undefined
          ? this.settings.defaultOpen
          : explicit === "true");
      details.dataset.fdLastObserved = String(next);
      details.open = next;
    }
    this.livePreview?.refreshEditors();
  }
}

interface RenderedCode {
  codeEl: HTMLElement;
  text: string;
}

interface RenderedFold {
  detailsEl: HTMLDetailsElement;
  metaEl: HTMLElement;
  text: string;
  explicitOpen: boolean | null;
  stateKey: string;
  /** Last state set by us. A matching `toggle` event is not a user change. */
  lastObservedState: boolean;
}

function readCodeLanguage(pre: HTMLElement, codeEl: HTMLElement): string | null {
  for (const element of [pre, codeEl]) {
    for (const cls of Array.from(element.classList)) {
      if (!cls.startsWith("language-")) continue;
      const language = normaliseLanguage(cls);
      if (language) return language;
    }
  }
  return null;
}

/**
 * Renders one fenced code block that contains at least one fold region. It
 * owns the per-region open state and keeps meta/copy controls in sync with
 * plugin settings without re-rendering the surrounding Markdown.
 */
class CodeBlockView extends MarkdownRenderChild {
  private readonly folds: RenderedFold[] = [];
  private readonly renderedCode: RenderedCode[] = [];
  private copyEl!: HTMLButtonElement;
  private copyTimer: number | null = null;
  private renderToken = 0;

  constructor(
    containerEl: HTMLElement,
    private readonly plugin: FoldableDetailsPlugin,
    private readonly parts: CodeBlockPart[],
    private readonly cleanedSource: string,
    private readonly language: string | null,
    private readonly lineStart: number | null,
    private readonly sourcePath: string,
  ) {
    super(containerEl);
  }

  override onload(): void {
    this.containerEl.empty();
    this.containerEl.addClass("fd-code-block");

    for (const [index, part] of this.parts.entries()) {
      if (part.type === "code") {
        // Rendered code conventionally ends with a newline. Apart from matching
        // Obsidian's own blocks, this makes an all-blank visible part (one
        // empty line, text === "") occupy a real line instead of only padding.
        this.renderCode(this.containerEl, `${part.text}\n`);
        continue;
      }

      const detailsEl = this.containerEl.createEl("details", {
        cls: "fd-code-fold",
        attr: { "data-fd-fold-index": String(index) },
      });
      const summaryEl = detailsEl.createEl("summary", { cls: "fd-code-fold-summary" });
      const chevronEl = summaryEl.createSpan({ cls: "fd-code-fold-chevron" });
      setIcon(chevronEl, "chevron-right");
      chevronEl.setAttribute("aria-hidden", "true");
      summaryEl.createSpan({ cls: "fd-code-fold-title", text: part.title });
      const metaEl = summaryEl.createSpan({ cls: "fd-code-fold-meta" });
      addFoldCollapseControl(detailsEl, part.title);
      const bodyEl = detailsEl.createDiv({ cls: "fd-code-fold-body" });
      // An empty fold has zero lines; other folds end with a newline just like
      // the surrounding visible code pieces.
      this.renderCode(bodyEl, part.text.length > 0 ? `${part.text}\n` : "");

      const stateKey = makeCodeFoldKey(
        this.sourcePath,
        this.lineStart,
        this.folds.length,
        this.cleanedSource,
      );
      this.folds.push({
        detailsEl,
        metaEl,
        text: part.text,
        explicitOpen: part.explicitOpen,
        stateKey,
        lastObservedState: false,
      });
    }

    this.copyEl = this.containerEl.createEl("button", {
      cls: "fd-code-copy clickable-icon",
      attr: { type: "button" },
    });
    setIcon(this.copyEl, "copy");
    this.registerDomEvent(this.copyEl, "click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      void this.copyToClipboard();
    });

    // Set initial states before listening: assigning `.open` emits a `toggle`
    // event and it must not overwrite the remembered state.
    this.applySettings();

    for (const fold of this.folds) {
      this.registerDomEvent(fold.detailsEl, "toggle", () => {
        if (fold.detailsEl.open === fold.lastObservedState) return;
        fold.lastObservedState = fold.detailsEl.open;
        this.plugin.rememberState(fold.stateKey, fold.detailsEl.open);
      });
    }

    this.plugin.registerCodeView(this);
    void this.highlightCode();
  }

  override onunload(): void {
    this.renderToken += 1;
    this.plugin.unregisterCodeView(this);
    if (this.copyTimer !== null) window.clearTimeout(this.copyTimer);
    this.copyTimer = null;
  }

  /** Called for setting changes while the containing Markdown view stays mounted. */
  applySettings(): void {
    if (!this.copyEl) return;

    const showCopy = this.plugin.settings.showCopyButton;
    this.copyEl.setAttribute("aria-label", dynamicText().copyCode);
    this.copyEl.setAttribute("data-tooltip-position", "top");
    this.copyEl.toggleClass("is-hidden", !showCopy);
    this.copyEl.setAttribute("aria-hidden", showCopy ? "false" : "true");
    this.copyEl.tabIndex = showCopy ? 0 : -1;
    this.containerEl.toggleClass("has-copy", showCopy);

    const showMeta = this.plugin.settings.showLineCount;
    for (const fold of this.folds) {
      fold.metaEl.setText(
        formatMeta(
          "fold-code",
          this.language,
          fold.text,
          showMeta,
          getUiLanguage(),
        ),
      );
      fold.metaEl.toggleClass("is-hidden", !showMeta);

      const remembered = this.plugin.getRememberedState(fold.stateKey);
      this.setFoldOpen(
        fold,
        remembered ?? fold.explicitOpen ?? this.plugin.settings.defaultOpen,
      );
    }
  }

  private renderCode(parent: HTMLElement, text: string): void {
    const attr: Record<string, string> = { tabindex: "0" };
    const preEl = parent.createEl("pre", { cls: "fd-code-pre", attr });
    const codeEl = preEl.createEl("code");
    if (this.language) {
      preEl.addClass(`language-${this.language}`);
      codeEl.addClass(`language-${this.language}`);
    }
    codeEl.setText(text);
    this.renderedCode.push({ codeEl, text });
  }

  private setFoldOpen(fold: RenderedFold, next: boolean): void {
    fold.lastObservedState = next;
    if (fold.detailsEl.open !== next) fold.detailsEl.open = next;
  }

  private async highlightCode(): Promise<void> {
    if (!this.language) return;
    const token = this.renderToken;

    try {
      const loaded: unknown = await loadPrism();
      if (token !== this.renderToken) return;
      if (!isPrismApi(loaded)) return;
      const grammar = loaded.languages[this.language];
      if (!grammar) return;

      for (const { codeEl, text } of this.renderedCode) {
        if (!codeEl.isConnected) continue;
        codeEl.empty();
        appendPrismTokens(codeEl, loaded.tokenize(text, grammar));
      }
    } catch {
      // Keep the already-rendered plain text if Prism cannot load this language.
    }
  }

  private async copyToClipboard(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.cleanedSource);
      this.showCopied();
    } catch {
      new Notice(dynamicText().copyFailed);
    }
  }

  private showCopied(): void {
    if (this.copyTimer !== null) window.clearTimeout(this.copyTimer);
    this.copyEl.setAttribute("aria-label", dynamicText().copied);
    setIcon(this.copyEl, "check");
    this.copyEl.addClass("is-copied");
    this.copyTimer = window.setTimeout(() => {
      this.copyTimer = null;
      if (!this.copyEl.isConnected) return;
      this.copyEl.setAttribute("aria-label", dynamicText().copyCode);
      setIcon(this.copyEl, "copy");
      this.copyEl.removeClass("is-copied");
    }, 1400);
  }
}
