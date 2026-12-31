import {
  Prec,
  StateEffect,
  StateField,
  type Extension,
  type EditorState,
  type Transaction,
} from "@codemirror/state";
import {
  Decoration,
  EditorView,
  ViewPlugin,
  WidgetType,
  type DecorationSet,
  type ViewUpdate,
} from "@codemirror/view";
import {
  Component,
  MarkdownRenderer,
  Notice,
  editorInfoField,
  editorLivePreviewField,
  setIcon,
  type App,
} from "obsidian";
import {
  canReuseScannedDocument,
  detailsSkeleton,
  formatMeta,
  makeCodeFoldKey,
  makeProseFoldKey,
  scanDocument,
  summaryTitleRange,
  type ScannedCodeBlock,
  type ScannedCodeFold,
  type ScannedMarkdownContainer,
  type ScannedDocument,
  type ScannedProseFold,
  type ScanReuseChange,
} from "./core";
import {
  defaultTitle,
  dynamicText,
  foldActionLabel,
  getUiLanguage,
} from "./i18n";
import {
  addFoldEditControl,
  enhanceNestedProseFolds,
} from "./foldDom";
import { resolveFoldEditorTarget } from "./foldEditor";
import { beginInlineProseEdit } from "./inlineFoldEditor";
import type { FoldableDetailsSettings } from "./settings";

/** The part of the plugin the Live Preview extension needs. */
export interface LivePreviewHost {
  app: App;
  settings: FoldableDetailsSettings;
  getRememberedState(key: string): boolean | undefined;
  rememberState(key: string, open: boolean): void;
}

interface SetOpenEffect {
  key: string;
  open: boolean;
}

interface LivePreviewValue {
  decorations: DecorationSet;
  /**
   * Toggles made since the editor state was created. These keep a fold open
   * while editing even when session-memory is disabled; that setting governs
   * state remembered across view re-renders, not the immediate click result.
   */
  overrides: Map<string, boolean>;
  /**
   * The fold spans that intersect the selection when these decorations were
   * built. A selection change that produces the same set cannot change any
   * replacement, so the state field can skip the rebuild entirely.
   */
  selectionKey: string;
}

const renderedProseComponents = new WeakMap<HTMLElement, Component>();

interface LineRange {
  from: number;
  to: number;
}

interface SpanIndex {
  starts: number[];
  /** Prefix maximum of endLine, sorted by startLine. */
  maxEnds: number[];
}

interface SelectionLayout {
  containerBlocks: ScannedMarkdownContainer[];
  containerIndex: SpanIndex;
  proseIndex: SpanIndex;
  touched: Set<string>;
  key: string;
}

interface SelectionSpan {
  startLine: number;
  endLine: number;
  key: string;
}

interface SelectionIndex {
  containerBlocks: ScannedMarkdownContainer[];
  containerIndex: SpanIndex;
  proseIndex: SpanIndex;
  /** Touchable fold spans, sorted by start line. */
  spans: SelectionSpan[];
  spanIndex: SpanIndex;
}

/** Sort spans once so a fold can be matched against many spans by binary search. */
function makeSpanIndex(
  spans: Array<{ startLine: number; endLine: number }>,
): SpanIndex {
  const sorted = [...spans].sort((a, b) => a.startLine - b.startLine);
  const starts = sorted.map((span) => span.startLine);
  const maxEnds: number[] = [];
  let max = -1;
  for (const span of sorted) {
    max = Math.max(max, span.endLine);
    maxEnds.push(max);
  }
  return { starts, maxEnds };
}

function lastSpanStartingAtOrBefore(starts: number[], line: number): number {
  let low = 0;
  let high = starts.length - 1;
  let found = -1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    const start = starts[middle];
    if (start !== undefined && start <= line) {
      found = middle;
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }
  return found;
}

function spanIndexContains(index: SpanIndex, start: number, end: number): boolean {
  const position = lastSpanStartingAtOrBefore(index.starts, start);
  return position >= 0 && (index.maxEnds[position] ?? -1) >= end;
}

function spanIndexOverlaps(index: SpanIndex, start: number, end: number): boolean {
  const position = lastSpanStartingAtOrBefore(index.starts, end);
  return position >= 0 && (index.maxEnds[position] ?? -1) >= start;
}

function mergeContainerBlocks(
  quoted: ScannedMarkdownContainer[],
  list: ScannedMarkdownContainer[],
): ScannedMarkdownContainer[] {
  const containers = new Map<string, ScannedMarkdownContainer>();
  for (const container of [...quoted, ...list]) {
    containers.set(`${container.startLine}:${container.endLine}`, container);
  }
  return [...containers.values()];
}

function containerKey(container: ScannedMarkdownContainer): string {
  return `c${container.startLine}:${container.endLine}`;
}

function proseKey(prose: ScannedProseFold): string {
  return `p${prose.openLine}:${prose.closeLine}`;
}

function codeFoldKey(block: ScannedCodeBlock, fold: ScannedCodeFold): string {
  return `k${block.openLine}:${fold.index}`;
}

const selectionIndexCache = new WeakMap<ScannedDocument, SelectionIndex>();

/**
 * Everything in a selection query that only depends on the parsed document.
 * Build it once per scan result instead of re-sorting containers, folds and
 * code blocks on every cursor move.
 */
function getSelectionIndex(scanned: ScannedDocument): SelectionIndex {
  const cached = selectionIndexCache.get(scanned);
  if (cached) return cached;

  const containerBlocks = mergeContainerBlocks(
    scanned.quotedProseBlocks,
    scanned.listProseBlocks,
  );
  const containerIndex = makeSpanIndex(containerBlocks);
  const proseIndex = makeSpanIndex(
    scanned.proseFolds.map((prose) => ({
      startLine: prose.openLine,
      endLine: prose.closeLine,
    })),
  );
  const spans: SelectionSpan[] = [];

  for (const container of containerBlocks) {
    spans.push({
      startLine: container.startLine,
      endLine: container.endLine,
      key: containerKey(container),
    });
  }
  for (const prose of scanned.proseFolds) {
    if (spanIndexContains(containerIndex, prose.openLine, prose.closeLine)) {
      continue;
    }
    spans.push({
      startLine: prose.openLine,
      endLine: prose.closeLine,
      key: proseKey(prose),
    });
  }
  for (const block of scanned.blocks) {
    if (block.folds.length === 0) continue;
    if (spanIndexContains(containerIndex, block.openLine, block.closeLine)) {
      continue;
    }
    if (spanIndexOverlaps(proseIndex, block.openLine, block.closeLine)) continue;
    for (const fold of block.folds) {
      spans.push({
        startLine: fold.openLine,
        endLine: fold.closeLine,
        key: codeFoldKey(block, fold),
      });
    }
  }
  spans.sort((a, b) => a.startLine - b.startLine);
  const index: SelectionIndex = {
    containerBlocks,
    containerIndex,
    proseIndex,
    spans,
    // makeSpanIndex copies and sorts the array. Stable sorting keeps its order
    // aligned with `spans` above, so the two prefix arrays can be queried.
    spanIndex: makeSpanIndex(spans),
  };
  selectionIndexCache.set(scanned, index);
  return index;
}

/**
 * Add all spans intersecting any selection line range. Walk back from the
 * last span starting before each range's end and stop as soon as the prefix
 * maximum proves no earlier span can reach the range. Nested folds remain
 * visible, but unrelated folds are never inspected.
 */
function collectTouchedSpans(
  index: SelectionIndex,
  lines: readonly LineRange[],
): Set<string> {
  const touched = new Set<string>();
  for (const range of lines) {
    let position = lastSpanStartingAtOrBefore(index.spanIndex.starts, range.to);
    while (position >= 0) {
      if ((index.spanIndex.maxEnds[position] ?? -1) < range.from) break;
      const span = index.spans[position];
      if (span && span.endLine >= range.from) touched.add(span.key);
      position -= 1;
    }
  }
  return touched;
}

/**
 * A block widget lives directly inside .cm-content, while the code block lines
 * themselves may be narrowed by a theme or snippet. Match an actual code line
 * so an expanded fold stays exactly as wide as the block around it.
 */
function syncFoldWidths(view: EditorView): void {
  // Skip the block-start and block-end lines: line-number plugins add their
  // gutter inset to the content lines, not to those boundary lines. Sampling a
  // boundary line would make an expanded fold's padding disagree with the
  // code lines around it.
  const foldElements = view.contentDOM.querySelectorAll<HTMLElement>(".fd-lp-fold");
  if (foldElements.length === 0) return;
  const contentLineSelector =
    ".cm-line.HyperMD-codeblock:not(.HyperMD-codeblock-begin):not(.HyperMD-codeblock-end)";
  const contentLines = Array.from(
    view.contentDOM.querySelectorAll<HTMLElement>(contentLineSelector),
  );
  const fallbackLine =
    contentLines[0] ??
    view.contentDOM.querySelector<HTMLElement>(".cm-line.HyperMD-codeblock");
  const measurements = new Map<
    HTMLElement | null,
    { width: number; paddingLeft: string; paddingRight: string } | null
  >();
  const readMeasurement = (sample: HTMLElement | null) => {
    if (measurements.has(sample)) return measurements.get(sample) ?? null;
    if (!sample) {
      measurements.set(null, null);
      return null;
    }
    const style = getComputedStyle(sample);
    const measurement = {
      width: sample.getBoundingClientRect().width,
      paddingLeft: style.paddingLeft,
      paddingRight: style.paddingRight,
    };
    measurements.set(sample, measurement);
    return measurement;
  };

  // Read every sample style before changing any fold style. Interleaving
  // getBoundingClientRect/getComputedStyle with style mutations forces the
  // browser to recalculate layout once per fold.
  const pending: Array<{
    fold: HTMLElement;
    measurement: { width: number; paddingLeft: string; paddingRight: string } | null;
  }> = [];
  for (const fold of foldElements) {
    const adjacent = [fold.previousElementSibling, fold.nextElementSibling].find(
      (node): node is HTMLElement =>
        node !== null &&
        node.instanceOf(HTMLElement) &&
        node.matches(contentLineSelector),
    );
    pending.push({
      fold,
      measurement: readMeasurement(adjacent ?? fallbackLine),
    });
  }

  for (const { fold, measurement } of pending) {
    // A collapsed fold is inset by the padding of its containing code line.
    // Mirror that inset on the expanded block widget so its header text stays
    // in exactly the same place when the fold is toggled.
    fold.style.setProperty("--fd-fold-pad-left", measurement?.paddingLeft ?? "0px");
    fold.style.setProperty("--fd-fold-pad-right", measurement?.paddingRight ?? "0px");
    if (measurement && measurement.width > 0) {
      fold.style.width = `${measurement.width}px`;
    } else {
      fold.style.removeProperty("width");
    }
  }

}

/**
 * The range to select when editing a code fold's raw source. Select the text
 * inside <summary> so typing immediately replaces the title; with no explicit
 * summary, place a cursor at the end of the opening line.
 */
function codeFoldEditRange(
  state: EditorState,
  fold: ScannedCodeFold,
): { from: number; to: number } {
  const hasSummaryLine = fold.bodyStartLine > fold.openLine + 1;
  const summaryLine = state.doc.line(
    hasSummaryLine ? fold.bodyStartLine : fold.openLine + 1,
  );
  return summaryTitleRange(summaryLine.text, summaryLine.from);
}

/**
 * A real `<details>` inside Live Preview, rebuilt from a whole-line
 * `<details>` / `<summary>` fold. The body is Markdown, so it is rendered with Obsidian's own
 * MarkdownRenderer rather than shown as source.
 */
class LivePreviewProseWidget extends WidgetType {
  constructor(
    private readonly host: LivePreviewHost,
    private readonly sourcePath: string,
    private readonly block: ScannedProseFold,
    private readonly initialOpen: boolean,
    private readonly stateKey: string,
  ) {
    super();
  }

  override eq(other: WidgetType): boolean {
    return (
      other instanceof LivePreviewProseWidget &&
      other.host === this.host &&
      other.sourcePath === this.sourcePath &&
      other.stateKey === this.stateKey &&
      other.block.openLine === this.block.openLine &&
      other.block.closeLine === this.block.closeLine &&
      other.block.explicitOpen === this.block.explicitOpen &&
      other.initialOpen === this.initialOpen &&
      other.block.title === this.block.title &&
      other.block.body === this.block.body
    );
  }

  override toDOM(view: EditorView): HTMLElement {
    const details = createEl("details", { cls: "fd-prose fd-lp-prose" });
    details.open = this.initialOpen;
    details.dataset.fdKey = this.stateKey;

    details.createEl("summary", {
      cls: "fd-prose-summary",
      text: this.block.title,
    });
    addFoldEditControl(details, this.block.title, () => {
      const source = view.state.doc.toString();
      const line = view.state.doc.line(this.block.openLine + 1);
      const target = resolveFoldEditorTarget(source, line.from, line.from, {
        defaultOpen: this.host.settings.defaultOpen,
        proseDefaultTitle: defaultTitle("fold"),
        codeDefaultTitle: defaultTitle("fold-code"),
      });
      if (target.mode !== "edit-prose") return;
      beginInlineProseEdit(details, {
        app: this.host.app,
        target,
        onSave: (markdown, savedTarget, collapse) => {
          // Remember the arrow-triggered collapse before the document change
          // rebuilds this widget; otherwise its old open state would win.
          if (collapse) this.host.rememberState(this.stateKey, false);
          view.dispatch({
            changes: {
              from: savedTarget.from,
              to: savedTarget.to,
              insert: markdown,
            },
            userEvent: "input",
          });
          const end = savedTarget.from + markdown.length;
          const endLine = view.state.doc.lineAt(end);
          const afterEnd =
            endLine.to < view.state.doc.length ? endLine.to + 1 : endLine.to;
          view.dispatch({
            selection: { anchor: afterEnd },
            scrollIntoView: true,
          });
          view.focus();
        },
      });
    });

    const content = details.createDiv({
      cls: "fd-prose-content markdown-rendered",
    });

    let lastObserved = this.initialOpen;
    details.addEventListener("toggle", () => {
      if (details.open === lastObserved) return;
      lastObserved = details.open;
      this.host.rememberState(this.stateKey, details.open);
    });

    const component = new Component();
    renderedProseComponents.set(details, component);
    component.load();
    if (this.block.body.trim().length > 0) {
      details.dataset.fdRendering = "true";
      void MarkdownRenderer.render(
        this.host.app,
        this.block.body,
        content,
        this.sourcePath,
        component,
      )
        .then(() => enhanceNestedProseFolds(content))
        .catch(() => undefined)
        .finally(() => {
          delete details.dataset.fdRendering;
        });
    }
    return details;
  }

  override destroy(dom: HTMLElement): void {
    const component = renderedProseComponents.get(dom);
    if (!component) return;
    renderedProseComponents.delete(dom);
    component.unload();
  }

  override ignoreEvent(): boolean {
    return true;
  }
}

/**
 * A blockquote or Callout containing a prose fold. Obsidian's Live Preview
 * renders quoted Markdown as a separate embed, which does not accept raw
 * `<details>` markup inside the embed. Render the whole quoted region with
 * MarkdownRenderer instead, exactly as an embedded note would be rendered.
 */
class LivePreviewContainerWidget extends WidgetType {
  constructor(
    private readonly host: LivePreviewHost,
    private readonly sourcePath: string,
    private readonly block: ScannedMarkdownContainer,
  ) {
    super();
  }

  override eq(other: WidgetType): boolean {
    return (
      other instanceof LivePreviewContainerWidget &&
      other.host === this.host &&
      other.sourcePath === this.sourcePath &&
      other.block.startLine === this.block.startLine &&
      other.block.endLine === this.block.endLine &&
      other.block.source === this.block.source
    );
  }

  override toDOM(view: EditorView): HTMLElement {
    const root = createDiv({ cls: "fd-lp-container" });
    const content = root.createDiv({
      cls: "fd-lp-container-rendered markdown-rendered",
    });
    const component = new Component();
    renderedProseComponents.set(root, component);
    component.load();
    void MarkdownRenderer.render(
      this.host.app,
      this.block.source,
      content,
      this.sourcePath,
      component,
    )
      .then(() => enhanceNestedProseFolds(content))
      .catch(() => undefined);

    const edit = root.createEl("button", {
      cls: "fd-lp-container-edit clickable-icon",
      attr: {
        type: "button",
        "aria-label": dynamicText().editFold,
        "data-tooltip-position": "left",
      },
    });
    setIcon(edit, "pencil");
    edit.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      const line = view.state.doc.line(this.block.startLine + 1);
      view.dispatch({
        selection: { anchor: line.from },
        scrollIntoView: true,
      });
      view.focus();
    });
    edit.addEventListener("keydown", (event) => {
      event.stopPropagation();
    });

    return root;
  }

  override destroy(dom: HTMLElement): void {
    const component = renderedProseComponents.get(dom);
    if (!component) return;
    renderedProseComponents.delete(dom);
    component.unload();
  }

  override ignoreEvent(): boolean {
    return true;
  }
}

/**
 * A header row rendered inside an otherwise normal code block. Collapsed
 * regions replace all lines from the opening marker through the closing
 * marker; expanded regions only replace the marker lines, leaving the code
 * editable with Obsidian's regular CodeMirror highlighting.
 */
class LivePreviewFoldWidget extends WidgetType {
  constructor(
    private readonly controller: LivePreviewController,
    private readonly sourcePath: string,
    private readonly block: ScannedCodeBlock,
    private readonly fold: ScannedCodeFold,
    private readonly open: boolean,
    private readonly showMeta: boolean,
    private readonly showCopy: boolean,
    private readonly metaText: string,
  ) {
    super();
  }

  override eq(other: WidgetType): boolean {
    return (
      other instanceof LivePreviewFoldWidget &&
      other.controller === this.controller &&
      other.sourcePath === this.sourcePath &&
      other.block.openLine === this.block.openLine &&
      other.fold.index === this.fold.index &&
      other.open === this.open &&
      other.showMeta === this.showMeta &&
      other.showCopy === this.showCopy &&
      other.metaText === this.metaText &&
      other.fold.title === this.fold.title &&
      other.block.cleanedSource === this.block.cleanedSource
    );
  }

  private get stateKey(): string {
    return makeCodeFoldKey(this.sourcePath, this.block.openLine, this.fold.index);
  }

  private toggle(view: EditorView): void {
    this.controller.toggle(view, this.stateKey, !this.open);
  }

  private edit(view: EditorView): void {
    const range = codeFoldEditRange(view.state, this.fold);
    view.dispatch({
      selection: { anchor: range.from, head: range.to },
      scrollIntoView: true,
    });
    view.focus();
  }

  private copy(button: HTMLButtonElement): void {
    void this.copyText(button);
  }

  private async copyText(button: HTMLButtonElement): Promise<void> {
    const text = dynamicText();
    try {
      // This control lives inside the fold's own header. It copies the hidden
      // region, not the surrounding code block.
      await navigator.clipboard.writeText(this.fold.text);
      if (!button.isConnected) return;
      button.setAttribute("aria-label", text.copied);
      button.classList.add("is-copied");
      setIcon(button, "check");
      window.setTimeout(() => {
        if (!button.isConnected) return;
        button.setAttribute("aria-label", text.copyFold);
        button.classList.remove("is-copied");
        setIcon(button, "copy");
      }, 1400);
    } catch {
      new Notice(text.copyFailed);
    }
  }

  override toDOM(view: EditorView): HTMLElement {
    const wrap = createEl("div", { cls: "fd-lp-fold" });
    if (this.open) wrap.addClass("is-open");
    wrap.dataset.fdStateKey = this.stateKey;

    const header = wrap.createDiv({
      cls: "fd-code-fold-summary fd-lp-fold-header",
    });
    header.tabIndex = 0;
    header.setAttribute("role", "button");
    header.setAttribute("aria-expanded", String(this.open));
    header.setAttribute(
      "aria-label",
      foldActionLabel(this.open, this.fold.title),
    );
    const chevron = header.createSpan({ cls: "fd-code-fold-chevron" });
    chevron.setAttribute("aria-hidden", "true");
    setIcon(chevron, "chevron-right");

    header.createSpan({ cls: "fd-code-fold-title", text: this.fold.title });

    if (this.showMeta) {
      header.createSpan({ cls: "fd-code-fold-meta", text: this.metaText });
    }

    if (this.showCopy) {
      const copy = header.createEl("button", {
        cls: "fd-lp-fold-copy clickable-icon",
        attr: {
          type: "button",
          "aria-label": dynamicText().copyFold,
          "data-tooltip-position": "top",
        },
      });
      setIcon(copy, "copy");
      copy.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        this.copy(copy);
      });
      copy.addEventListener("keydown", (event) => {
        event.stopPropagation();
      });
    }

    const edit = header.createEl("button", {
      cls: "fd-lp-fold-edit clickable-icon",
      attr: {
        type: "button",
        "aria-label": dynamicText().editFold,
        "data-tooltip-position": "top",
      },
    });
    setIcon(edit, "pencil");
    edit.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.edit(view);
    });
    edit.addEventListener("keydown", (event) => {
      event.stopPropagation();
    });

    header.addEventListener("click", (event) => {
      if (
        (event.target as Element | null)?.closest(
          ".fd-lp-fold-copy, .fd-lp-fold-edit",
        )
      ) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      this.toggle(view);
    });
    header.addEventListener("mousedown", (event) => {
      event.preventDefault();
      event.stopPropagation();
    });
    header.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      event.stopPropagation();
      this.toggle(view);
    });

    // A block widget is a direct child of .cm-content, while Obsidian code
    // lines can be narrowed by a theme (some use 90%). Match the width of an
    // actual code line instead of assuming that the content area is the same.
    this.controller.scheduleFoldWidths(view);

    return wrap;
  }

  override destroy(dom: HTMLElement): void {
    void dom;
  }

  override ignoreEvent(): boolean {
    return true;
  }
}

/**
 * While a long expanded fold is scrolled past its header, the summary is out
 * of reach. Keep one compact control in the editor's top-right corner whenever
 * an open fold's body is on screen and its header is not. This covers both
 * code folds and Live Preview prose widgets. The button is positioned outside
 * CodeMirror's scrolling content, so it stays in reach at any scroll depth.
 */
class FloatingFoldCollapse {
  private readonly button: HTMLButtonElement;
  private readonly widthObserver: ResizeObserver;
  private key: string | null = null;
  private frame = 0;
  private readonly onScroll = () => this.schedule();

  constructor(
    private readonly view: EditorView,
    private readonly controller: LivePreviewController,
  ) {
    const text = dynamicText().collapseFold;
    this.button = this.view.dom.createEl("button", {
      cls: "fd-fold-collapse-floating",
      attr: {
        type: "button",
        "aria-label": text,
        "data-tooltip-position": "top",
      },
    });
    setIcon(this.button, "chevron-up");
    this.button.createSpan({ text });
    this.button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (this.key) this.controller.toggle(this.view, this.key, false);
    });
    this.view.scrollDOM.addEventListener("scroll", this.onScroll, { passive: true });
    // One observer per editor view. Every fold in the document shares it;
    // requests are coalesced into the controller's per-view animation frame.
    this.widthObserver = new ResizeObserver(() => {
      this.controller.scheduleFoldWidths(this.view);
    });
    this.widthObserver.observe(this.view.contentDOM);
    this.schedule();
  }

  update(update: ViewUpdate): void {
    if (
      update.docChanged ||
      update.selectionSet ||
      update.viewportChanged ||
      update.geometryChanged
    ) {
      this.schedule();
    }
  }

  private schedule(): void {
    if (this.frame || !this.view.dom.isConnected) return;
    const win = this.view.dom.ownerDocument.defaultView;
    if (!win) return;
    this.frame = win.requestAnimationFrame(() => {
      this.frame = 0;
      this.refresh();
    });
  }

  private refresh(): void {
    const bounds = this.view.scrollDOM.getBoundingClientRect();
    const headerKeys = new Set<string>();
    const intersects = (element: HTMLElement): boolean => {
      const rect = element.getBoundingClientRect();
      return rect.bottom > bounds.top + 6 && rect.top < bounds.bottom - 6;
    };

    for (const header of this.view.contentDOM.querySelectorAll<HTMLElement>(
      ".fd-lp-fold.is-open",
    )) {
      if (intersects(header) && header.dataset.fdStateKey) {
        headerKeys.add(header.dataset.fdStateKey);
      }
    }

    let key: string | null = null;
    let anchor: HTMLElement | null = null;
    for (const line of this.view.contentDOM.querySelectorAll<HTMLElement>(
      ".fd-lp-fold-body-line",
    )) {
      const lineKey = line.dataset.fdFoldKey;
      if (lineKey && !headerKeys.has(lineKey) && intersects(line)) {
        key = lineKey;
        anchor = line;
        break;
      }
    }

    if (!key) {
      for (const details of this.view.contentDOM.querySelectorAll<HTMLDetailsElement>(
        "details.fd-lp-prose[open]:not(.fd-inline-editing)",
      )) {
        const summary = details.querySelector<HTMLElement>(":scope > summary");
        const content = details.querySelector<HTMLElement>(
          ":scope > .fd-prose-content",
        );
        const lineKey = details.dataset.fdKey;
        if (
          lineKey &&
          summary &&
          content &&
          !intersects(summary) &&
          intersects(content)
        ) {
          key = lineKey;
          anchor = content;
          break;
        }
      }
    }

    if (anchor) {
      // Hug the visible fold's right border and pin the control to the top of
      // the scrolling viewport rather than to the editor's outer edge.
      const editor = this.view.dom.getBoundingClientRect();
      const line = anchor.getBoundingClientRect();
      this.button.style.right = `${Math.max(0, editor.right - line.right)}px`;
      this.button.style.top = `${Math.max(0, bounds.top - editor.top)}px`;
    }

    this.key = key;
    this.button.classList.toggle("is-visible", key !== null);
    this.button.tabIndex = key !== null ? 0 : -1;
  }

  destroy(): void {
    if (this.frame) {
      this.view.dom.ownerDocument.defaultView?.cancelAnimationFrame(this.frame);
    }
    this.view.scrollDOM.removeEventListener("scroll", this.onScroll);
    this.widthObserver.disconnect();
    this.button.remove();
  }
}

/**
 * Registers one StateField per plugin instance. The field is what makes the
 * whole thing work in Live Preview: Markdown postprocessors only see rendered
 * HTML, while Obsidian renders fenced code blocks as CodeMirror source lines.
 */
export class LivePreviewController {
  private readonly rebuildEffect = StateEffect.define<{
    clearOverrides: boolean;
  }>();
  private readonly setOpenEffect = StateEffect.define<SetOpenEffect>();
  private readonly widthFrames = new WeakMap<EditorView, number>();
  private readonly docScanCache = new WeakMap<
    object,
    { language: string; data: ScannedDocument }
  >();
  readonly stateField: StateField<LivePreviewValue>;
  readonly extension: Extension;

  constructor(private readonly host: LivePreviewHost) {
    const rebuildEffect = this.rebuildEffect;
    const setOpenEffect = this.setOpenEffect;

    this.stateField = StateField.define<LivePreviewValue>({
      create: (state) => this.createValue(state, new Map()),
      update: (value, tr) => {
        let overrides = value.overrides;
        let overridesCloned = false;
        let explicitRebuild = false;

        for (const effect of tr.effects) {
          if (effect.is(setOpenEffect)) {
            // Expand-all can dispatch hundreds of effects in one transaction.
            // Copy the map once, not once per key.
            if (!overridesCloned) {
              overrides = new Map(overrides);
              overridesCloned = true;
            }
            overrides.set(effect.value.key, effect.value.open);
            explicitRebuild = true;
          } else if (effect.is(rebuildEffect)) {
            // A settings refresh behaves like a fresh preview: manually opened
            // regions reset unless session memory is enabled. A layout sync,
            // by contrast, keeps in-editor overrides for this editor.
            if (effect.value.clearOverrides) {
              overrides = new Map();
              overridesCloned = true;
            }
            explicitRebuild = true;
          }
        }

        const before = tr.startState.field(editorLivePreviewField, false);
        const after = tr.state.field(editorLivePreviewField, false);
        if (before !== after) explicitRebuild = true;

        if (!tr.docChanged && !explicitRebuild) {
          if (!tr.selection) return value;
          // Most cursor moves do not change which fold is being edited. The
          // renderer would produce the same replacements, so compare the
          // touched-fold signature before rebuilding anything.
          if (after === true) {
            const scanned = this.getScanned(tr.state);
            const signature = scanned
              ? this.selectionLayout(tr.state, scanned).key
              : "";
            if (signature === value.selectionKey) return value;
          }
          return this.createValue(tr.state, overrides);
        }

        if (tr.docChanged && after === true && !explicitRebuild) {
          // A text edit outside all structural ranges (and without a newline)
          // cannot change the parse. Reuse both the scan and, when the
          // selection still touches the same folds, the mapped decoration
          // set instead of rebuilding every widget.
          const reused = this.reuseScan(tr);
          if (reused) {
            const selection = this.selectionLayout(tr.state, reused);
            if (selection.key === value.selectionKey) {
              return {
                overrides,
                decorations: value.decorations.map(tr.changes),
                selectionKey: selection.key,
              };
            }
          }
        }

        return this.createValue(tr.state, overrides);
      },
      provide: (field) =>
        EditorView.decorations.from(field, (value) => value.decorations),
    });
    // Obsidian's built-in Live Preview renders raw HTML with its own block
    // decorations. Our replacement must be consulted first, otherwise the
    // built-in renderer wins and the Markdown inside <details> stays literal.
    const controller = this;
    this.extension = [
      Prec.highest(this.stateField),
      ViewPlugin.fromClass(
        class extends FloatingFoldCollapse {
          constructor(view: EditorView) {
            super(view, controller);
          }
        },
      ),
      EditorView.updateListener.of((update) => {
        if (update.docChanged) controller.completeDetailsOpening(update);
        if (!update.docChanged && !update.geometryChanged) return;
        controller.scheduleFoldWidths(update.view);
      }),
    ];
  }

  private isLivePreview(state: EditorState): boolean {
    try {
      return state.field(editorLivePreviewField, false) === true;
    } catch {
      return false;
    }
  }

  /**
   * Parsing is pure and deterministic for one document version. A selection
   * change keeps the same Text object, so the most recent scan can be reused
   * instead of running the four scanners again for every arrow-key press.
   */
  private getScanned(state: EditorState): ScannedDocument | null {
    const language = getUiLanguage();
    const cached = this.docScanCache.get(state.doc);
    if (cached && cached.language === language) return cached.data;
    try {
      const data = scanDocument(
        state.doc.toString(),
        defaultTitle("fold"),
        defaultTitle("fold-code"),
      );
      this.docScanCache.set(state.doc, { language, data });
      return data;
    } catch {
      return null;
    }
  }

  /**
   * Try to reuse the previous scan for a same-line-count plain text edit.
   * The pure guard conservatively rejects structure markers, container
   * prefixes and lines inside (or next to) an existing fold, fence or
   * container. Newlines and multi-line replacements always take the full
   * scan path because their line coordinates cannot be reused.
   */
  private reuseScan(tr: Transaction): ScannedDocument | null {
    if (tr.startState.doc.lines !== tr.newDoc.lines) return null;
    const language = getUiLanguage();
    const previous = this.docScanCache.get(tr.startState.doc);
    if (!previous || previous.language !== language) return null;

    const changes: ScanReuseChange[] = [];
    let valid = true;
    tr.changes.iterChanges((fromA, toA, fromB, toB) => {
      if (!valid) return;
      const oldLine = tr.startState.doc.lineAt(fromA).number - 1;
      const oldEndLine = tr.startState.doc.lineAt(toA).number - 1;
      const newLine = tr.newDoc.lineAt(fromB).number - 1;
      const newEndLine = tr.newDoc.lineAt(toB).number - 1;
      if (oldLine !== oldEndLine || newLine !== newEndLine || oldLine !== newLine) {
        valid = false;
        return;
      }
      changes.push({
        line: oldLine,
        oldText: tr.startState.doc.line(oldLine + 1).text,
        newText: tr.newDoc.line(newLine + 1).text,
      });
    });
    if (!valid || changes.length === 0) return null;
    if (!canReuseScannedDocument(previous.data, changes)) return null;

    this.docScanCache.set(tr.newDoc, { language, data: previous.data });
    return previous.data;
  }

  /**
   * Coalesce every width-sync source for one editor (its view update, content
   * resize, and a newly mounted widget) into one animation frame. This also
   * replaces the old one-ResizeObserver-per-fold fan-out.
   */
  scheduleFoldWidths(view: EditorView): void {
    if (!view.dom.isConnected || this.widthFrames.has(view)) return;
    const win = view.dom.ownerDocument.defaultView;
    if (!win) return;
    const frame = win.requestAnimationFrame(() => {
      this.widthFrames.delete(view);
      if (view.dom.isConnected) syncFoldWidths(view);
    });
    this.widthFrames.set(view, frame);
  }

  private selectionLayout(
    state: EditorState,
    scanned: ScannedDocument,
  ): SelectionLayout {
    const lines: LineRange[] = state.selection.ranges.map((range) => ({
      from: state.doc.lineAt(range.from).number - 1,
      to: state.doc.lineAt(range.to).number - 1,
    }));
    const index = getSelectionIndex(scanned);
    const touched = collectTouchedSpans(index, lines);

    return {
      containerBlocks: index.containerBlocks,
      containerIndex: index.containerIndex,
      proseIndex: index.proseIndex,
      touched,
      key: [...touched].sort().join("|"),
    };
  }

  private createValue(
    state: EditorState,
    overrides: Map<string, boolean>,
  ): LivePreviewValue {
    if (!this.isLivePreview(state)) {
      return { overrides, decorations: Decoration.none, selectionKey: "" };
    }
    const scanned = this.getScanned(state);
    if (!scanned) {
      return { overrides, decorations: Decoration.none, selectionKey: "" };
    }
    const selection = this.selectionLayout(state, scanned);
    return {
      overrides,
      selectionKey: selection.key,
      decorations: this.buildDecorations(state, overrides, scanned, selection),
    };
  }

  /**
   * Turn a line the user just completed as a standalone `<details>` opening
   * tag into an empty fold skeleton. This runs from an update listener rather
   * than an input handler because Obsidian's own editor extensions may consume
   * text input before plugin input handlers get a chance to see it.
   */
  private completeDetailsOpening(update: ViewUpdate): void {
    if (!this.host.settings.autoComplete) return;
    if (!update.transactions.some((tr) => tr.isUserEvent("input"))) return;
    const selection = update.state.selection.main;
    if (!selection.empty) return;
    const line = update.state.doc.lineAt(selection.head);
    if (selection.head !== line.to) return;

    const previous = update.startState.doc.lineAt(
      Math.min(update.startState.doc.length, selection.head),
    );
    // Do not expand an opening line that was already complete. That would
    // interrupt someone changing attributes on an existing fold.
    if (detailsSkeleton(previous.text)) return;
    const skeleton = detailsSkeleton(line.text);
    if (!skeleton) return;

    update.view.dispatch({
      changes: { from: line.from, to: line.to, insert: skeleton.text },
      selection: { anchor: line.from + skeleton.cursor },
      userEvent: "input.complete",
      scrollIntoView: true,
    });
  }

  /** Rebuild every currently mounted Markdown editor after a settings change. */
  refreshEditors(): void {
    this.rebuildEditors(true);
  }

  /**
   * Re-read session state after switching panes or editor modes. The editor
   * state itself is reused across reading view and Live Preview, so its
   * decorations would otherwise show the state from before the switch.
   */
  syncEditors(): void {
    this.rebuildEditors(false);
  }

  private rebuildEditors(clearOverrides: boolean): void {
    this.host.app.workspace.iterateAllLeaves((leaf) => {
      const view = leaf.view as unknown as { editor?: { cm?: EditorView } };
      const editorView = view.editor?.cm;
      if (!editorView) return;
      try {
        editorView.dispatch({
          effects: this.rebuildEffect.of({ clearOverrides }),
        });
      } catch {
        // A leaf can be in the middle of unloading; there is nothing to update.
      }
    });
  }

  toggle(view: EditorView, key: string, open: boolean): void {
    this.host.rememberState(key, open);
    view.dispatch({ effects: this.setOpenEffect.of({ key, open }) });
  }

  /**
   * Apply one state to every fold the active editor knows about. The editor
   * keeps working in its normal mode: prose and code folds rebuild through
   * their ordinary state effects, while quote/Callout/list widgets only need
   * their rendered `<details>` elements updated.
   */
  setAllFolds(view: EditorView, open: boolean): boolean {
    let livePreview = false;
    try {
      livePreview = view.state.field(editorLivePreviewField, false) === true;
    } catch {
      return false;
    }
    if (!livePreview) return false;

    let sourcePath = "";
    try {
      sourcePath =
        view.state.field(editorInfoField, false)?.file?.path ?? "";
    } catch {
      // Inline editors still get per-editor state keys.
    }

    const scanned = this.getScanned(view.state);
    if (!scanned) return false;
    const keys = new Set<string>();
    try {
      for (const fold of scanned.proseFolds) {
        keys.add(makeProseFoldKey(sourcePath, fold.openLine));
      }
      for (const block of scanned.blocks) {
        for (const fold of block.folds) {
          keys.add(makeCodeFoldKey(sourcePath, block.openLine, fold.index));
        }
      }
    } catch {
      return false;
    }

    const containerDetails = view.contentDOM.querySelectorAll<HTMLDetailsElement>(
      ".fd-lp-container details",
    );
    if (keys.size === 0 && containerDetails.length === 0) return false;

    for (const key of keys) this.host.rememberState(key, open);
    if (keys.size > 0) {
      view.dispatch({
        effects: Array.from(keys, (key) =>
          this.setOpenEffect.of({ key, open }),
        ),
      });
    }
    for (const details of Array.from(containerDetails)) details.open = open;
    return true;
  }

  private buildDecorations(
    state: EditorState,
    overrides: Map<string, boolean>,
    scanned: ScannedDocument,
    selection: SelectionLayout,
  ): DecorationSet {
    let sourcePath = "";
    try {
      sourcePath = state.field(editorInfoField, false)?.file?.path ?? "";
    } catch {
      // Inline editors without a file still get a stable per-editor state key.
    }

    const ranges = [];
    const settings = this.host.settings;
    const language = getUiLanguage();

    // Quote/Callout and list containers are rendered from source through
    // MarkdownRenderer. This keeps the outer container (including its list
    // marker or Callout styling) around the folds inside it.
    const blocks = scanned.blocks;
    const proseFolds = scanned.proseFolds;
    const containerBlocks = selection.containerBlocks;

    for (const container of containerBlocks) {
      if (selection.touched.has(containerKey(container))) continue;

      ranges.push(
        Decoration.replace({
          widget: new LivePreviewContainerWidget(
            this.host,
            sourcePath,
            container,
          ),
          block: true,
        }).range(
          state.doc.line(container.startLine + 1).from,
          state.doc.line(container.endLine + 1).to,
        ),
      );
    }

    for (const prose of proseFolds) {
      if (
        spanIndexContains(
          selection.containerIndex,
          prose.openLine,
          prose.closeLine,
        )
      ) {
        // A fold inside a container is rendered by the container widget's
        // MarkdownRenderer, not as a second overlapping block replacement.
        continue;
      }
      // With the cursor inside a prose fold, show its HTML source so it stays
      // editable. Moving out replaces it with the rendered widget again.
      if (selection.touched.has(proseKey(prose))) continue;
      const from = state.doc.line(prose.openLine + 1).from;
      const to = state.doc.line(prose.closeLine + 1).to;
      const stateKey = makeProseFoldKey(sourcePath, prose.openLine);
      const open =
        this.host.getRememberedState(stateKey) ??
        overrides.get(stateKey) ??
        prose.explicitOpen ??
        settings.defaultOpen;
      ranges.push(
        Decoration.replace({
          widget: new LivePreviewProseWidget(
            this.host,
            sourcePath,
            prose,
            open,
            stateKey,
          ),
          block: true,
        }).range(from, to),
      );
    }

    for (const block of blocks) {
      if (block.folds.length === 0) continue;
      if (
        spanIndexContains(
          selection.containerIndex,
          block.openLine,
          block.closeLine,
        )
      ) {
        // Code folds inside the rendered container are handled by its
        // MarkdownRenderer as well; don't add overlapping replacements.
        continue;
      }
      if (
        spanIndexOverlaps(
          selection.proseIndex,
          block.openLine,
          block.closeLine,
        )
      ) {
        // A fenced block inside a prose-fold widget is rendered by
        // MarkdownRenderer and handled by the normal Markdown postprocessor.
        continue;
      }

      for (const fold of block.folds) {
        const key = makeCodeFoldKey(sourcePath, block.openLine, fold.index);
        // Match prose folds: while the selection is inside this fold, show
        // its raw source so the tags and summary can be edited in place.
        if (selection.touched.has(codeFoldKey(block, fold))) continue;

        const remembered = this.host.getRememberedState(key);
        const open =
          remembered ??
          overrides.get(key) ??
          fold.explicitOpen ??
          settings.defaultOpen;

        const opener = state.doc.line(fold.openLine + 1);
        const closer = state.doc.line(fold.closeLine + 1);
        const metaText = formatMeta(
          "fold-code",
          block.language,
          fold.text,
          settings.showLineCount,
          language,
        );
        const widget = new LivePreviewFoldWidget(
          this,
          sourcePath,
          block,
          fold,
          open,
          settings.showLineCount,
          settings.showCopyButton,
          metaText,
        );

        if (open) {
          const body = state.doc.line(fold.bodyStartLine + 1);
          ranges.push(
            Decoration.replace({ widget, block: true, inclusiveEnd: false }).range(
              opener.from,
              body.from,
            ),
          );
          const bodyLast = closer.number - 1;
          for (let lineNumber = body.number; lineNumber <= bodyLast; lineNumber += 1) {
            const line = state.doc.line(lineNumber);
            const classes = ["fd-lp-fold-body-line"];
            if (lineNumber === body.number) {
              // A replacement that spans into the body's line start makes
              // Obsidian skip its code-block line decoration for that first
              // line. Restore the same classes so it keeps the code font,
              // background, padding, and measured line height.
              classes.push(
                "HyperMD-codeblock",
                "HyperMD-codeblock-bg",
                "fd-lp-fold-body-first",
              );
            }
            if (lineNumber === bodyLast) classes.push("fd-lp-fold-body-last");
            ranges.push(
              Decoration.line({
                class: classes.join(" "),
                attributes: { "data-fd-fold-key": key },
              }).range(line.from),
            );
          }
          ranges.push(
            Decoration.replace({}).range(
              closer.from,
              Math.min(state.doc.length, closer.to + 1),
            ),
          );
        } else {
          ranges.push(
            Decoration.replace({ widget, inclusive: false }).range(
              opener.from,
              closer.to,
            ),
          );
        }
      }
    }

    if (ranges.length === 0) return Decoration.none;
    return Decoration.set(ranges, true);
  }
}
