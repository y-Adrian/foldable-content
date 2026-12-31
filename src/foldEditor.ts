import {
  buildFoldSnippet,
  isLineInFencedCode,
  scanDocument,
  scanProseFolds,
  type ScannedCodeFold,
  type ScannedDocument,
  type ScannedProseFold,
} from "./core";

export type FoldEditorMode = "insert" | "edit-prose" | "edit-code";
export type FoldEditorKind = "prose" | "code";

/**
 * Everything the modal needs to turn a draft into a replacement for one
 * source range. Offsets are character offsets in the editor's current note.
 */
export interface FoldEditorTarget {
  from: number;
  to: number;
  mode: FoldEditorMode;
  kind: FoldEditorKind;
  title: string;
  body: string;
  /** Initial checkbox state in the editor. */
  open: boolean;
  /** Title used when the field is left empty. */
  fallbackTitle: string;
  /** Quote marker or list indentation removed while presenting the draft. */
  prefix: string;
  /** A quoted blank line needs its `>` marker; an indented blank line does not. */
  prefixBlankLines: boolean;
  /** Keep a zero-selection insertion on its own lines. */
  leadingNewline: boolean;
  trailingNewline: boolean;
  /** Language of the enclosing fence, when a draft is created inside code. */
  codeLanguage: string | null;
}

export interface FoldEditorDraft {
  title: string;
  body: string;
  open: boolean;
}

export interface FoldEditorResolveOptions {
  defaultOpen: boolean;
  proseDefaultTitle: string;
  codeDefaultTitle: string;
}

const QUOTE_PREFIX = /^(?: {0,3}> ?)+/;
const INDENT = /^[ \t]*/;
const EOL = /\r\n|\r|\n/g;

function lineStartsOf(source: string): number[] {
  const starts = [0];
  EOL.lastIndex = 0;
  for (const match of source.matchAll(EOL)) {
    starts.push((match.index ?? 0) + match[0].length);
  }
  return starts;
}

/** Character offset of the start of a zero-based line in the note. */
export function lineStartOffset(source: string, lineIndex: number): number {
  const starts = lineStartsOf(source);
  return starts[Math.max(0, Math.min(lineIndex, starts.length - 1))] ?? 0;
}

/** Index of the line containing a character offset. */
function lineAtOffset(starts: readonly number[], offset: number): number {
  let low = 0;
  let high = starts.length - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (starts[middle]! <= offset) low = middle;
    else high = middle - 1;
  }
  return low;
}

/** End offset of a line, excluding its line break. */
function lineEndOffset(
  source: string,
  starts: readonly number[],
  line: number,
): number {
  let end = starts[line + 1] ?? source.length;
  if (end > starts[line]! && source[end - 1] === "\n") end -= 1;
  if (end > starts[line]! && source[end - 1] === "\r") end -= 1;
  return end;
}

function lineText(
  source: string,
  starts: readonly number[],
  line: number,
): string {
  return source.slice(starts[line]!, lineEndOffset(source, starts, line));
}

function removeIndent(body: string, indent: string): string {
  if (!indent) return body;
  return body
    .split("\n")
    .map((line) => (line.startsWith(indent) ? line.slice(indent.length) : line))
    .join("\n");
}

function proseTarget(
  source: string,
  starts: readonly number[],
  fold: ScannedProseFold,
  options: FoldEditorResolveOptions,
  quotePrefix: string,
): FoldEditorTarget {
  const line = lineText(source, starts, fold.openLine);
  const prefix = quotePrefix || (INDENT.exec(line)?.[0] ?? "");
  return {
    from: starts[fold.openLine]!,
    to: lineEndOffset(source, starts, fold.closeLine),
    mode: "edit-prose",
    kind: "prose",
    title: fold.title,
    body: quotePrefix ? fold.body : removeIndent(fold.body, prefix),
    open: fold.explicitOpen ?? options.defaultOpen,
    fallbackTitle: options.proseDefaultTitle,
    prefix,
    prefixBlankLines: quotePrefix.length > 0,
    leadingNewline: false,
    trailingNewline: false,
    codeLanguage: null,
  };
}

function codeTarget(
  source: string,
  starts: readonly number[],
  fold: ScannedCodeFold,
  options: FoldEditorResolveOptions,
  prefix: string,
  quotePrefix: string,
  language: string | null,
): FoldEditorTarget {
  return {
    from: starts[fold.openLine]!,
    to: lineEndOffset(source, starts, fold.closeLine),
    mode: "edit-code",
    kind: "code",
    title: fold.title,
    body: fold.text,
    open: fold.explicitOpen ?? options.defaultOpen,
    fallbackTitle: options.codeDefaultTitle,
    prefix,
    prefixBlankLines: quotePrefix.length > 0,
    leadingNewline: false,
    trailingNewline: false,
    codeLanguage: language,
  };
}

function innermostFold(
  folds: readonly ScannedProseFold[],
  line: number,
): ScannedProseFold | undefined {
  let found: ScannedProseFold | undefined;
  for (const fold of folds) {
    if (line < fold.openLine || line > fold.closeLine) continue;
    if (!found || fold.openLine >= found.openLine) found = fold;
  }
  return found;
}

function innermostCodeFold(
  blocks: ScannedDocument["blocks"],
  line: number,
): { block: ScannedDocument["blocks"][number]; fold: ScannedCodeFold } | undefined {
  for (const block of blocks) {
    if (line < block.openLine || line > block.closeLine) continue;
    for (const fold of block.folds) {
      if (line >= fold.openLine && line <= fold.closeLine) {
        return { block, fold };
      }
    }
  }
  return undefined;
}

/** Remove all leading quote markers, matching `scanQuotedProseBlocks`. */
function unwrapQuote(line: string): string {
  return line.replace(QUOTE_PREFIX, "");
}

/**
 * Work out what the visual editor should load for the current selection:
 * wrap a selection, edit the innermost fold under the cursor (including a
 * fold inside a quote), or start a fresh fold at the cursor. Offsets always
 * refer to the unmodified source and are safe to pass to Editor.replaceRange.
 */
export function resolveFoldEditorTarget(
  source: string,
  from: number,
  to: number,
  options: FoldEditorResolveOptions,
): FoldEditorTarget {
  const start = Math.max(0, Math.min(from, to, source.length));
  const end = Math.min(source.length, Math.max(from, to));
  const starts = lineStartsOf(source);
  const scanned = scanDocument(
    source,
    options.proseDefaultTitle,
    options.codeDefaultTitle,
  );
  const line = lineAtOffset(starts, start);

  if (end > start) {
    const inCode = scanned.blocks.some(
      (block) => line >= block.openLine && line <= block.closeLine,
    );
    return {
      from: start,
      to: end,
      mode: "insert",
      kind: inCode ? "code" : "prose",
      title: inCode ? options.codeDefaultTitle : options.proseDefaultTitle,
      body: source.slice(start, end),
      open: options.defaultOpen,
      fallbackTitle: inCode
        ? options.codeDefaultTitle
        : options.proseDefaultTitle,
      prefix: "",
      prefixBlankLines: false,
      // Wrapping a word inside a paragraph must still make the fold a block.
      leadingNewline: start > 0 && source[start - 1] !== "\n",
      trailingNewline: end < source.length && source[end] !== "\n",
      codeLanguage: null,
    };
  }

  const proseFolds = scanProseFolds(
    source,
    options.proseDefaultTitle,
    true,
  );
  const prose = innermostFold(proseFolds, line);
  if (prose) {
    return proseTarget(source, starts, prose, options, "");
  }

  const code = innermostCodeFold(scanned.blocks, line);
  if (code) {
    return codeTarget(source, starts, code.fold, options, "", "", code.block.language);
  }

  // Quoted prose/code is scanned after removing the quote markers. The
  // scanner deliberately reports the whole quote as one container because
  // that is what the renderer replaces. For editing, recover the innermost
  // fold inside that container and put the quote markers back on save.
  for (const container of scanned.quotedProseBlocks) {
    if (line < container.startLine || line > container.endLine) continue;
    const lines = source
      .slice(
        starts[container.startLine]!,
        lineEndOffset(source, starts, container.endLine),
      )
      .split(/\r\n|\r|\n/);
    const unwrapped = lines.map(unwrapQuote).join("\n");
    const subStarts = lineStartsOf(unwrapped);
    const relativeLine = line - container.startLine;
    const subProse = scanProseFolds(
      unwrapped,
      options.proseDefaultTitle,
      true,
    );
    const quotedProse = innermostFold(subProse, relativeLine);
    const prefix =
      QUOTE_PREFIX.exec(lineText(source, starts, container.startLine))?.[0] ??
      "";
    if (quotedProse) {
      const target = proseTarget(
        unwrapped,
        subStarts,
        quotedProse,
        options,
        prefix,
      );
      return {
        ...target,
        from: starts[container.startLine + quotedProse.openLine]!,
        to: lineEndOffset(
          source,
          starts,
          container.startLine + quotedProse.closeLine,
        ),
      };
    }
    const sub = scanDocument(
      unwrapped,
      options.proseDefaultTitle,
      options.codeDefaultTitle,
    );
    const quotedCode = innermostCodeFold(sub.blocks, relativeLine);
    if (quotedCode) {
      const target = codeTarget(
        unwrapped,
        subStarts,
        quotedCode.fold,
        options,
        prefix,
        prefix,
        quotedCode.block.language,
      );
      return {
        ...target,
        from: starts[container.startLine + quotedCode.fold.openLine]!,
        to: lineEndOffset(
          source,
          starts,
          container.startLine + quotedCode.fold.closeLine,
        ),
      };
    }
  }

  const inCode = isLineInFencedCode(source, line);
  const kind = inCode ? "code" : "prose";
  const fallbackTitle = inCode
    ? options.codeDefaultTitle
    : options.proseDefaultTitle;
  return {
    from: source.length === 0 ? 0 : start,
    to: source.length === 0 ? 0 : start,
    mode: "insert",
    kind,
    title: fallbackTitle,
    body: "",
    open: options.defaultOpen,
    fallbackTitle,
    prefix: "",
    prefixBlankLines: false,
    leadingNewline:
      source.length > 0 && start > 0 && source[start - 1] !== "\n",
    trailingNewline:
      source.length > 0 &&
      start < source.length &&
      source[start] !== "\n",
    codeLanguage: null,
  };
}

function prefixSnippet(
  snippet: string,
  prefix: string,
  blankLines: boolean,
): string {
  if (!prefix) return snippet;
  return snippet
    .split("\n")
    .map((line) => {
      if (line.length > 0) return `${prefix}${line}`;
      return blankLines ? prefix.trimEnd() : "";
    })
    .join("\n");
}

/**
 * Build the Markdown written back to the note. The delimiter is always the
 * existing `<details>` syntax, so a visual edit can never introduce a second
 * markup dialect. Indentation/quote prefixes from the source are preserved.
 */
export function buildFoldEditorMarkdown(
  target: FoldEditorTarget,
  draft: FoldEditorDraft,
): string {
  const title = draft.title.trim().length > 0 ? draft.title : target.fallbackTitle;
  const snippet = buildFoldSnippet(draft.body, title, {
    initialOpen: draft.open,
    // Inside a code block a blank line would be code content. In prose the
    // blank line lets Obsidian parse headings/lists inside the fold.
    blankAfterSummary: target.kind === "prose",
  });
  let text = prefixSnippet(snippet, target.prefix, target.prefixBlankLines);
  if (target.leadingNewline) text = `\n${text}`;
  if (target.trailingNewline) text = `${text}\n`;
  return text;
}

export interface FoldShortcutInsertion {
  from: number;
  to: number;
  insert: string;
  /** Zero-based line containing the new `<details>` opener. */
  openLine: number;
  /** Character offset after the new fold, where the cursor must sit for it to render. */
  cursor: number;
  kind: FoldEditorKind;
}

/**
 * Build the edit for the "new editable fold" shortcut. Leave a blank line
 * after the closing tag so a following block starts cleanly, the cursor can
 * move outside the fold, and Live Preview renders it as a widget instead of
 * raw source. If the original text already has a blank line at this point,
 * reuse it instead of adding another one.
 */
export function planFoldShortcutInsertion(
  source: string,
  from: number,
  to: number,
  options: FoldEditorResolveOptions,
): FoldShortcutInsertion | null {
  const target = resolveFoldEditorTarget(source, from, to, options);
  if (target.mode !== "insert") return null;

  const suffix = source.slice(target.to);
  const hasBlankLineAfter = /^(?:\r\n|\r|\n)[ \t]*(?:\r\n|\r|\n)/.test(
    suffix,
  );
  const trailingNewline = !hasBlankLineAfter;
  const insert = buildFoldEditorMarkdown(
    { ...target, trailingNewline },
    { title: target.title, body: target.body, open: target.open },
  );
  const openIndex = insert.indexOf("<details");
  if (openIndex < 0) return null;

  const nextSource = source.slice(0, target.from) + insert + source.slice(target.to);
  const openLine = nextSource
    .slice(0, target.from + openIndex)
    .split(/\r\n|\r|\n/).length - 1;
  let cursor = target.from + insert.length;
  if (nextSource[cursor] === "\r") cursor += nextSource[cursor + 1] === "\n" ? 2 : 1;
  else if (nextSource[cursor] === "\n") cursor += 1;

  return {
    from: target.from,
    to: target.to,
    insert,
    openLine,
    cursor,
    kind: target.kind,
  };
}
