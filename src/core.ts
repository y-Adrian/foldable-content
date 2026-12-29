export type FoldKind = "fold" | "fold-code";

export const DEFAULT_TITLES: Record<FoldKind, string> = {
  fold: "details",
  "fold-code": "details",
};

const LANGUAGE_PATTERN = /^[a-z0-9_+#.-]+$/i;

export function normaliseLanguage(value: string | null | undefined): string | null {
  if (!value) return null;
  const cleaned = value.trim().toLowerCase().replace(/^language-/, "");
  return cleaned.length > 0 && cleaned.length <= 40 && LANGUAGE_PATTERN.test(cleaned)
    ? cleaned
    : null;
}

const DETAILS_OPEN_RE = /^\s*<details\b([^>]*)>\s*(.*?)\s*$/i;
const SUMMARY_LINE_RE = /^\s*<summary\b[^>]*>(.*?)<\/summary>\s*$/i;
const SUMMARY_INLINE_RE = /^<summary\b[^>]*>(.*?)<\/summary>$/i;
const DETAILS_CLOSE_RE = /^\s*<\/details>\s*$/i;

export interface DetailsOpening {
  /** `true` for `<details open>`, `null` when the open attribute is absent. */
  explicitOpen: boolean | null;
  /** Plain-text summary if `<summary>...</summary>` was on the opening line. */
  summary: string | null;
}

function summaryText(raw: string): string {
  return raw
    .replace(/<[^>]*>/g, " ")
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (whole, entity: string) => {
      const name = entity.toLowerCase();
      if (name === "amp") return "&";
      if (name === "lt") return "<";
      if (name === "gt") return ">";
      if (name === "quot") return '"';
      if (name === "apos") return "'";
      if (name === "nbsp") return " ";
      const numeric = name.startsWith("#x")
        ? Number.parseInt(name.slice(2), 16)
        : name.startsWith("#")
          ? Number.parseInt(name.slice(1), 10)
          : Number.NaN;
      return Number.isFinite(numeric) && numeric > 0 && numeric <= 0x10ffff
        ? String.fromCodePoint(numeric)
        : whole;
    })
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Parse a whole-line `<details>` opener. `<details>`, `<details open>` and
 * `<details open="open">` are accepted. A complete `<summary>Title</summary>`
 * may follow on the same line; otherwise it is read from the next line.
 */
export function parseDetailsOpening(line: string): DetailsOpening | null {
  const trimmed = line.trim();
  if (!trimmed) return null;
  const match = DETAILS_OPEN_RE.exec(trimmed);
  if (!match) return null;

  const attrs = match[1] ?? "";
  const rest = (match[2] ?? "").trim();
  let summary: string | null = null;
  if (rest.length > 0) {
    const inline = SUMMARY_INLINE_RE.exec(rest);
    if (!inline) return null;
    summary = summaryText(inline[1] ?? "");
  }

  return {
    explicitOpen: /(?:^|\s)open(?=\s|=|$)/i.test(attrs) ? true : null,
    summary,
  };
}

export interface DetailsSkeleton {
  /** The replacement for the whole opening-tag line. */
  text: string;
  /** Cursor offset within `text`, immediately after the opening `<summary>`. */
  cursor: number;
}

/**
 * Turn a completed, standalone `<details>` line into an empty fold skeleton.
 * Attributes such as `open` are preserved, and the surrounding indentation is
 * repeated on every new line. Inline prose, self-closing tags and an opening
 * tag that already has an inline body are deliberately left alone.
 */
export function detailsSkeleton(line: string): DetailsSkeleton | null {
  const match = /^([ \t]*)<details\b[^<>]*>[ \t]*$/i.exec(line);
  if (!match) return null;
  const indent = match[1] ?? "";
  const openingTag = line.trim();
  if (openingTag.endsWith("/>")) return null;

  const text =
    `${indent}${openingTag}\n` +
    `${indent}<summary></summary>\n\n` +
    `${indent}</details>`;
  const cursor =
    indent.length + openingTag.length + 1 + indent.length + "<summary>".length;
  return { text, cursor };
}

/**
 * Convert a skeleton's cursor offset into the line/column pair accepted by
 * Obsidian's Editor API. The opening line is the line being completed.
 */
export function skeletonCursorPosition(
  skeleton: DetailsSkeleton,
  openingLine: number,
): { line: number; ch: number } {
  const lines = skeleton.text.slice(0, skeleton.cursor).split("\n");
  return {
    line: openingLine + lines.length - 1,
    ch: lines.at(-1)?.length ?? 0,
  };
}

function parseSummaryLine(line: string): string | null {
  const match = SUMMARY_LINE_RE.exec(line);
  return match ? summaryText(match[1] ?? "") : null;
}

/**
 * Document offsets of the text inside a `<summary>` tag, used to select a
 * fold's title when entering source-edit mode. With no explicit summary, the
 * collapsed range sits at the end of the line.
 */
export function summaryTitleRange(
  line: string,
  lineFrom: number,
): { from: number; to: number } {
  let closeAt = -1;
  for (const match of line.matchAll(/<\/summary>/gi)) {
    closeAt = match.index ?? closeAt;
  }
  if (closeAt < 0) {
    const end = lineFrom + line.length;
    return { from: end, to: end };
  }

  let contentStart = 0;
  for (const match of line.matchAll(/<summary\b[^>]*>/gi)) {
    const start = match.index ?? 0;
    if (start >= closeAt) break;
    contentStart = start + match[0].length;
  }
  return { from: lineFrom + contentStart, to: lineFrom + closeAt };
}

/** One visible code segment or one folded region of a fenced code block. */
export type CodeBlockPart =
  | {
      type: "code";
      /** The source lines of this part, joined with `\n` but without a final newline. */
      text: string;
      /** Zero-based line index of the first line within the original code block. */
      startLine: number;
    }
  | {
      type: "fold";
      /** The hidden lines, joined with `\n` but without a final newline. */
      text: string;
      /** Zero-based line index of the first hidden line within the original code block. */
      startLine: number;
      /** Zero-based line index of the `<details>` line within the code block. */
      openLine: number;
      /** Zero-based line index of the `</details>` line within the code block. */
      closeLine: number;
      title: string;
      /** `true` when the `<details>` tag has an `open` attribute, else `null`. */
      explicitOpen: boolean | null;
    };

export interface ParsedCodeBlock {
  /** Alternating visible code segments and folded regions, in source order. */
  parts: CodeBlockPart[];
  foldCount: number;
  hasFold: boolean;
  /** The whole block with successful fold marker lines removed. Used by Copy. */
  cleanedSource: string;
}

/**
 * Convert rendered code text (which normally carries a trailing newline) into
 * the source accepted by `parseCodeBlock`. Only one trailing newline is
 * removed, so deliberate blank lines at the end of a snippet are preserved.
 */
export function normaliseCodeSource(text: string): string {
  const normalised = text.replace(/\r\n?/g, "\n");
  return normalised.endsWith("\n") ? normalised.slice(0, -1) : normalised;
}

/**
 * Find fold regions delimited by whole-line HTML details tags:
 *
 *   <details>
 *   <summary>完整输出</summary>
 *   ...
 *   </details>
 *
 * `<details open>` starts expanded. The `<summary>` may be on the next line
 * or immediately after the opening tag on the same line. Unmatched tags are
 * left visible as ordinary code. A nested opening tag inside an open region is
 * treated as content, not as another fold.
 */
export function parseCodeBlock(
  source: string,
  defaultTitle: string = DEFAULT_TITLES["fold-code"],
): ParsedCodeBlock {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const parts: CodeBlockPart[] = [];
  let visibleStart = 0;
  let pending: {
    openLine: number;
    bodyStart: number;
    title: string;
    explicitOpen: boolean | null;
  } | null = null;
  let foldCount = 0;
  let index = 0;

  while (index < lines.length) {
    const line = lines[index] ?? "";
    if (pending === null) {
      const opening = parseDetailsOpening(line);
      if (!opening) {
        index += 1;
        continue;
      }

      if (index > visibleStart) {
        parts.push({
          type: "code",
          text: lines.slice(visibleStart, index).join("\n"),
          startLine: visibleStart,
        });
      }

      let bodyStart = index + 1;
      let title = opening.summary;
      if (title === null && bodyStart < lines.length) {
        const summary = parseSummaryLine(lines[bodyStart] ?? "");
        if (summary !== null) {
          title = summary;
          bodyStart += 1;
        }
      }
      pending = {
        openLine: index,
        bodyStart,
        title: title || defaultTitle,
        explicitOpen: opening.explicitOpen,
      };
      index = bodyStart;
      continue;
    }

    if (DETAILS_CLOSE_RE.test(line)) {
      parts.push({
        type: "fold",
        text: lines.slice(pending.bodyStart, index).join("\n"),
        startLine: pending.bodyStart,
        openLine: pending.openLine,
        closeLine: index,
        title: pending.title,
        explicitOpen: pending.explicitOpen,
      });
      foldCount += 1;
      pending = null;
      visibleStart = index + 1;
    }
    index += 1;
  }

  if (pending !== null) {
    // The opening tag was never closed: keep the whole tail visible.
    parts.push({
      type: "code",
      text: lines.slice(pending.openLine).join("\n"),
      startLine: pending.openLine,
    });
  } else if (visibleStart < lines.length) {
    parts.push({
      type: "code",
      text: lines.slice(visibleStart).join("\n"),
      startLine: visibleStart,
    });
  }

  // A completed fold followed by an unmatched opening can leave two adjacent
  // visible code pieces. Re-join them so the unmatched marker is truly plain
  // code, with no artificial fold-bar separator in the middle of the block.
  const mergedParts: CodeBlockPart[] = [];
  for (const part of parts) {
    const previous = mergedParts[mergedParts.length - 1];
    if (previous?.type === "code" && part.type === "code") {
      previous.text = `${previous.text}\n${part.text}`;
    } else {
      mergedParts.push({ ...part });
    }
  }

  return {
    parts: mergedParts,
    foldCount,
    hasFold: foldCount > 0,
    cleanedSource: mergedParts.map((part) => part.text).join("\n"),
  };
}

/** A successfully closed fold, with positions relative to the whole document. */
export interface ScannedCodeFold {
  /** Zero-based ordinal among the folds in this code block. */
  index: number;
  /** Zero-based document line index of the opening `<details>` tag. */
  openLine: number;
  /** Zero-based document line index of the first body line. */
  bodyStartLine: number;
  /** Zero-based document line index of the closing `</details>` tag. */
  closeLine: number;
  title: string;
  text: string;
  explicitOpen: boolean | null;
}

/** A fenced code block found by `scanFencedCodeBlocks`. */
export interface ScannedCodeBlock {
  /** Zero-based document line index of the opening fence. */
  openLine: number;
  /** Zero-based document line index of the closing fence. */
  closeLine: number;
  language: string | null;
  /** Everything between the fences, without a final newline. */
  source: string;
  cleanedSource: string;
  parts: CodeBlockPart[];
  folds: ScannedCodeFold[];
}

const FENCE_OPEN = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const FENCE_CLOSE = /^ {0,3}(`{3,}|~{3,})[ \t]*$/;

/**
 * Replace HTML comment text with spaces while walking a line. Comments are
 * only special outside code fences, so callers must preserve fenced lines.
 */
function stripHtmlCommentsFromLine(
  line: string,
  inComment: boolean,
): { text: string; inComment: boolean } {
  let text = "";
  let cursor = 0;

  while (cursor < line.length) {
    if (inComment) {
      const end = line.indexOf("-->", cursor);
      if (end === -1) {
        text += " ".repeat(line.length - cursor);
        cursor = line.length;
        break;
      }
      text += " ".repeat(end + 3 - cursor);
      cursor = end + 3;
      inComment = false;
      continue;
    }

    const start = line.indexOf("<!--", cursor);
    if (start === -1) {
      text += line.slice(cursor);
      break;
    }
    text += line.slice(cursor, start);
    const end = line.indexOf("-->", start + 4);
    if (end === -1) {
      text += " ".repeat(line.length - start);
      inComment = true;
      cursor = line.length;
    } else {
      text += " ".repeat(end + 3 - start);
      cursor = end + 3;
    }
  }

  return { text, inComment };
}

/**
 * Mask HTML comments while leaving fenced code untouched. Fences inside a
 * comment are inert, and tags inside a fence are not HTML or comments.
 */
function maskIgnoredMarkdown(lines: string[]): {
  masked: string[];
  inFence: Set<number>;
} {
  const masked = lines.slice();
  const inFence = new Set<number>();
  let inComment = false;
  let cursor = 0;

  while (cursor < lines.length) {
    const stripped = stripHtmlCommentsFromLine(lines[cursor] ?? "", inComment);
    inComment = stripped.inComment;
    masked[cursor] = stripped.text;

    const opener = FENCE_OPEN.exec(stripped.text);
    if (!opener) {
      cursor += 1;
      continue;
    }
    const marker = opener[1] ?? "";
    const info = opener[2] ?? "";
    if (marker[0] === "`" && info.includes("`")) {
      cursor += 1;
      continue;
    }

    let closeLine = -1;
    for (let line = cursor + 1; line < lines.length; line += 1) {
      const closer = FENCE_CLOSE.exec(lines[line] ?? "");
      const candidate = closer?.[1] ?? "";
      if (candidate.length >= marker.length && candidate[0] === marker[0]) {
        closeLine = line;
        break;
      }
    }
    if (closeLine === -1) {
      for (let line = cursor; line < lines.length; line += 1) {
        masked[line] = lines[line] ?? "";
        inFence.add(line);
      }
      break;
    }

    // Fenced content is literal Markdown: an HTML comment opener in a code
    // sample must not hide the rest of the document.
    for (let line = cursor; line <= closeLine; line += 1) {
      masked[line] = lines[line] ?? "";
      inFence.add(line);
    }
    cursor = closeLine + 1;
  }

  return { masked, inFence };
}

/**
 * One normalised snapshot of a document. Every scanner needs the same split
 * lines and comment/fence mask, so the Live Preview rebuild reuses this
 * preparation instead of repeating it four times per editor update.
 */
interface PreparedMarkdown {
  lines: string[];
  masked: string[];
  inFence: Set<number>;
}

function prepareMarkdownLines(lines: string[]): PreparedMarkdown {
  const { masked, inFence } = maskIgnoredMarkdown(lines);
  return { lines, masked, inFence };
}

function prepareMarkdownText(documentText: string): PreparedMarkdown {
  return prepareMarkdownLines(documentText.replace(/\r\n?/g, "\n").split("\n"));
}

/**
 * Find fenced code blocks and the closed fold regions inside them, with the
 * document line positions needed by a Live Preview CodeMirror extension.
 *
 * This intentionally only understands fenced blocks. Callouts and other
 * Markdown containers render their own child Markdown through the normal
 * postprocessor, so they do not need to be scanned here.
 */
export function scanFencedCodeBlocks(
  documentText: string,
  defaultTitle: string = DEFAULT_TITLES["fold-code"],
): ScannedCodeBlock[] {
  return scanFencedCodeBlocksFrom(prepareMarkdownText(documentText), defaultTitle);
}

function scanFencedCodeBlocksFrom(
  prepared: PreparedMarkdown,
  defaultTitle: string,
): ScannedCodeBlock[] {
  const { lines, masked } = prepared;
  const blocks: ScannedCodeBlock[] = [];
  let cursor = 0;

  while (cursor < lines.length) {
    const opener = FENCE_OPEN.exec(masked[cursor] ?? "");
    if (!opener) {
      cursor += 1;
      continue;
    }

    const marker = opener[1] ?? "";
    const fenceChar = marker[0];
    const fenceLength = marker.length;
    const info = opener[2] ?? "";
    // CommonMark: a backtick fence's info string cannot itself contain a
    // backtick. This also stops inline ```code``` looking like an opener.
    if (fenceChar === "`" && info.includes("`")) {
      cursor += 1;
      continue;
    }

    let closeLine = -1;
    for (let line = cursor + 1; line < lines.length; line += 1) {
      const closer = FENCE_CLOSE.exec(lines[line] ?? "");
      const candidate = closer?.[1] ?? "";
      if (
        candidate.length >= fenceLength &&
        candidate[0] === fenceChar
      ) {
        closeLine = line;
        break;
      }
    }

    if (closeLine === -1) break; // An unclosed fence consumes the rest.

    const sourceLines = lines.slice(cursor + 1, closeLine);
    const source = sourceLines.join("\n");
    const parsed = parseCodeBlock(source, defaultTitle);
    const foldParts = parsed.parts.filter(
      (part): part is Extract<CodeBlockPart, { type: "fold" }> =>
        part.type === "fold",
    );
    const folds: ScannedCodeFold[] = foldParts.map((part, index) => ({
      index,
      openLine: cursor + 1 + part.openLine,
      bodyStartLine: cursor + 1 + part.startLine,
      closeLine: cursor + 1 + part.closeLine,
      title: part.title,
      text: part.text,
      explicitOpen: part.explicitOpen,
    }));

    const languageWord = info.trim().split(/\s+/)[0] ?? "";
    blocks.push({
      openLine: cursor,
      closeLine,
      language: normaliseLanguage(languageWord),
      source,
      cleanedSource: parsed.cleanedSource,
      parts: parsed.parts,
      folds,
    });
    cursor = closeLine + 1;
  }

  return blocks;
}

/** A closed prose fold delimited by the same `<details>` tags used in code. */
export interface ScannedProseFold {
  /** Zero-based document line index of the `<details>` line. */
  openLine: number;
  /** Zero-based document line index of the `</details>` line. */
  closeLine: number;
  title: string;
  /** `true` when the tag has an `open` attribute, else `null`. */
  explicitOpen: boolean | null;
  /** Markdown inside the details element, without summary or outer blank lines. */
  body: string;
}

/**
 * Find prose folds outside fenced code blocks. Fences are skipped because the
 * same tags inside a fence belong to that code block and are handled by
 * `parseCodeBlock`.
 *
 * Nested folds are returned as part of their outermost fold's body. The
 * Markdown renderer turns them into real inner `<details>` elements, while
 * this scanner deliberately returns only the outer range so that a Live
 * Preview replacement never overlaps an inner one.
 */
export function scanProseFolds(
  documentText: string,
  defaultTitle: string = DEFAULT_TITLES.fold,
  nested = false,
): ScannedProseFold[] {
  return scanProseFoldsFrom(prepareMarkdownText(documentText), defaultTitle, nested);
}

function scanProseFoldsFrom(
  prepared: PreparedMarkdown,
  defaultTitle: string = DEFAULT_TITLES.fold,
  nested = false,
): ScannedProseFold[] {
  const { lines, masked, inFence } = prepared;
  const blocks: ScannedProseFold[] = [];

  // YAML properties are not Markdown body. Do not turn comment-looking values
  // in a frontmatter property into a fold.
  let scanStart = 0;
  if ((lines[0] ?? "").trim() === "---") {
    for (let line = 1; line < lines.length; line += 1) {
      if (/^(?:---|\.\.\.)[ \t]*$/.test(lines[line] ?? "")) {
        scanStart = line + 1;
        break;
      }
    }
  }

  const stack: Array<{
    openLine: number;
    bodyStart: number;
    title: string;
    explicitOpen: boolean | null;
  }> = [];

  for (let line = scanStart; line < lines.length; line += 1) {
    if (inFence.has(line)) continue;
    const text = masked[line] ?? "";

    // Four spaces (or a tab) at the start of a line is an indented code
    // sample, not a fold. Folds in lists should use up to three leading
    // spaces so their intent is unambiguous to this line-oriented scanner.
    if (/^(?: {4}|\t)/.test(text)) continue;

    const opening = parseDetailsOpening(text);
    if (opening) {
      let bodyStart = line + 1;
      let title = opening.summary;
      if (title === null && bodyStart < lines.length && !inFence.has(bodyStart)) {
        const summary = parseSummaryLine(masked[bodyStart] ?? "");
        if (summary !== null) {
          title = summary;
          bodyStart += 1;
        }
      }
      stack.push({
        openLine: line,
        bodyStart,
        title: title || defaultTitle,
        explicitOpen: opening.explicitOpen,
      });
      continue;
    }

    if (!DETAILS_CLOSE_RE.test(text) || stack.length === 0) continue;
    const closed = stack.pop()!;

    // Live Preview cannot decorate overlapping ranges, so its default view is
    // only the outermost fold. Reading view asks for every nested range so it
    // can rebuild each level around Obsidian's rendered sibling blocks.
    if (!nested && stack.length > 0) continue;

    let bodyStart = closed.bodyStart;
    let bodyEnd = line;
    while (bodyStart < bodyEnd && (lines[bodyStart] ?? "").trim() === "") {
      bodyStart += 1;
    }
    while (bodyEnd > bodyStart && (lines[bodyEnd - 1] ?? "").trim() === "") {
      bodyEnd -= 1;
    }
    blocks.push({
      openLine: closed.openLine,
      closeLine: line,
      title: closed.title,
      explicitOpen: closed.explicitOpen,
      body: lines.slice(bodyStart, bodyEnd).join("\n"),
    });
  }

  if (nested) blocks.sort((a, b) => a.openLine - b.openLine);
  return blocks;
}

/**
 * A contiguous Markdown container (blockquote/Callout or list block) that
 * contains at least one prose fold.
 *
 * Obsidian's Live Preview parses quoted Markdown as a rendered embed and list
 * items as line-based editor content. Raw `<details>` tags inside either do not
 * turn into reliably working folds, so the whole container is rendered again
 * as one Markdown unit in Live Preview.
 */
export interface ScannedMarkdownContainer {
  /** Zero-based index of the first line of the container. */
  startLine: number;
  /** Zero-based index of the last line of the container. */
  endLine: number;
  /** Original Markdown source, including any container prefixes. */
  source: string;
}

const QUOTED_LINE = /^ {0,3}>/;
const QUOTED_LINE_PREFIX = /^(?: {0,3}> ?)+/;

/**
 * Find contiguous blockquote/Callout regions containing at least one prose
 * fold or a code-block fold. Nested quote depths are understood for
 * detection; the exact source (with prefixes) is kept for `MarkdownRenderer`.
 */
export function scanQuotedProseBlocks(
  documentText: string,
  defaultTitle: string = DEFAULT_TITLES.fold,
): ScannedMarkdownContainer[] {
  return scanQuotedProseBlocksFrom(prepareMarkdownText(documentText), defaultTitle);
}

function scanQuotedProseBlocksFrom(
  prepared: PreparedMarkdown,
  defaultTitle: string,
): ScannedMarkdownContainer[] {
  const { lines, masked, inFence } = prepared;
  const blocks: ScannedMarkdownContainer[] = [];
  let cursor = 0;

  while (cursor < lines.length) {
    if (inFence.has(cursor) || !QUOTED_LINE.test(masked[cursor] ?? "")) {
      cursor += 1;
      continue;
    }

    const startLine = cursor;
    const unwrapped: string[] = [];
    while (
      cursor < lines.length &&
      !inFence.has(cursor) &&
      QUOTED_LINE.test(masked[cursor] ?? "")
    ) {
      unwrapped.push(
        (masked[cursor] ?? "").replace(QUOTED_LINE_PREFIX, ""),
      );
      cursor += 1;
    }

    // Both scanners expect whole-line tags and fences, so quoted `<details>`
    // and quoted code fences work here after removing the quote marker (or
    // nested quote markers).
    const unquoted = unwrapped.join("\n");
    if (!/<details\b/i.test(unquoted)) {
      continue;
    }
    const sub = prepareMarkdownLines(unwrapped);
    const hasProseFold =
      scanProseFoldsFrom(sub, defaultTitle).length > 0;
    const hasCodeFold = hasProseFold
      ? false
      : scanFencedCodeBlocksFrom(sub, DEFAULT_TITLES["fold-code"]).some(
          (block) => block.folds.length > 0,
        );
    if (!hasProseFold && !hasCodeFold) continue;
    blocks.push({
      startLine,
      endLine: cursor - 1,
      source: lines.slice(startLine, cursor).join("\n"),
    });
  }

  return blocks;
}

/**
 * Find lists containing a prose fold. The whole list item/block is rendered
 * through MarkdownRenderer so that its list marker, numbering, indentation,
 * and nested Markdown survive in Live Preview.
 */
export function scanListProseBlocks(
  documentText: string,
  defaultTitle: string = DEFAULT_TITLES.fold,
): ScannedMarkdownContainer[] {
  const prepared = prepareMarkdownText(documentText);
  return scanListProseBlocksFrom(
    prepared,
    defaultTitle,
    scanProseFoldsFrom(prepared, defaultTitle),
  );
}

function scanListProseBlocksFrom(
  prepared: PreparedMarkdown,
  defaultTitle: string,
  proseFolds: ScannedProseFold[],
): ScannedMarkdownContainer[] {
  const { lines, masked } = prepared;
  const listItem = /^ {0,3}(?:[-+*]|\d+[.)])[ \t]+/;
  const indented = /^[ \t]+/;
  const blocks = new Map<string, { startLine: number; endLine: number }>();
  const previousOwner = new Int32Array(lines.length);
  let owner = -1;
  for (let line = 0; line < lines.length; line += 1) {
    previousOwner[line] = owner;
    const text = masked[line] ?? "";
    if (text.trim() !== "" && !indented.test(text)) {
      owner = listItem.test(text) ? line : -1;
    }
  }

  // The old implementation walked forward from every fold to the end of its
  // list. Adjacent list items and blank lines are all part of one container,
  // so 800 list folds did O(n²) line visits. Precompute the end of each
  // qualifying run once and the lookup becomes O(1) per fold.
  const runEnd = new Int32Array(lines.length);
  let nextBreak = lines.length;
  for (let line = lines.length - 1; line >= 0; line -= 1) {
    const text = masked[line] ?? "";
    const qualifies =
      text.trim() === "" || indented.test(text) || listItem.test(text);
    if (qualifies) {
      runEnd[line] = nextBreak - 1;
    } else {
      nextBreak = line;
    }
  }
  const previousNonBlank = new Int32Array(lines.length);
  let nonBlank = -1;
  for (let line = 0; line < lines.length; line += 1) {
    if ((masked[line] ?? "").trim() !== "") nonBlank = line;
    previousNonBlank[line] = nonBlank;
  }

  for (const fold of proseFolds) {
    if (!indented.test(lines[fold.openLine] ?? "")) continue;

    // The list item that owns the indented fold is the nearest previous
    // top-level non-blank line. A non-list line there means this was an
    // indented code/quote construct rather than a list fold.
    const start = previousOwner[fold.openLine] ?? -1;
    if (start < 0) continue;

    // Include all following items and continuations, but not trailing blank
    // lines after the last item.
    const afterClose = fold.closeLine + 1;
    let end =
      afterClose < lines.length &&
      (() => {
        const text = masked[afterClose] ?? "";
        return (
          text.trim() === "" || indented.test(text) || listItem.test(text)
        );
      })()
        ? runEnd[afterClose]!
        : fold.closeLine;
    end = Math.max(fold.closeLine, previousNonBlank[end] ?? fold.closeLine);

    const key = `${start}:${end}`;
    if (!blocks.has(key)) {
      blocks.set(key, { startLine: start, endLine: end });
    }
  }

  const merged: Array<{ startLine: number; endLine: number }> = [];
  for (const block of [...blocks.values()].sort(
    (a, b) => a.startLine - b.startLine,
  )) {
    const previous = merged[merged.length - 1];
    if (previous && block.startLine <= previous.endLine) {
      // Two folds can belong to the same list (or to two lists that our
      // forward scan joined across their separating blank line). Keep one
      // container so the editor never receives overlapping replacements.
      previous.endLine = Math.max(previous.endLine, block.endLine);
    } else {
      merged.push(block);
    }
  }

  // Joining the source inside the fold loop above copied the tail of the
  // document once per fold when many lists merged into one container. Build
  // each merged source exactly once, after all ranges are final.
  return merged.map((block) => ({
    ...block,
    source: lines.slice(block.startLine, block.endLine + 1).join("\n"),
  }));
}

/** All parser results produced by one shared pass over a document. */
export interface ScannedDocument {
  blocks: ScannedCodeBlock[];
  proseFolds: ScannedProseFold[];
  quotedProseBlocks: ScannedMarkdownContainer[];
  listProseBlocks: ScannedMarkdownContainer[];
}

/**
 * Live Preview needs all four scanner results for the same document. Prepare
 * the lines, comment mask and fence mask once and pass that snapshot through
 * every scanner instead of splitting and masking the document four times.
 */
export function scanDocument(
  documentText: string,
  proseDefaultTitle: string = DEFAULT_TITLES.fold,
  codeDefaultTitle: string = DEFAULT_TITLES["fold-code"],
): ScannedDocument {
  const prepared = prepareMarkdownText(documentText);
  const proseFolds = scanProseFoldsFrom(prepared, proseDefaultTitle);
  return {
    blocks: scanFencedCodeBlocksFrom(prepared, codeDefaultTitle),
    proseFolds,
    quotedProseBlocks: scanQuotedProseBlocksFrom(prepared, proseDefaultTitle),
    listProseBlocks: scanListProseBlocksFrom(
      prepared,
      proseDefaultTitle,
      proseFolds,
    ),
  };
}

/** One line replaced at the same line number (no newline was added/removed). */
export interface ScanReuseChange {
  line: number;
  oldText: string;
  newText: string;
}

const FENCE_OR_DETAILS_LINE =
  /(?:<details\b|<\/details\s*>|<summary\b|<\/summary\s*>|^\s{0,3}(?:`{3,}|~{3,})|<!--|-->)/i;

/**
 * Compare only the Markdown container prefix (indentation, quote markers and
 * list markers). Changing that prefix can move a fold into or out of a
 * container even when no angle bracket was typed.
 */
function containerPrefix(line: string): string {
  return /^[ \t]*(?:(?:>[ \t]*)+)?(?:(?:[-+*]|\d+[.)])[ \t]+)?/.exec(line)?.[0] ?? "";
}

/**
 * A document is parsed as a whole today. This cheap guard recognises the
 * common edit that cannot change any scanner input: changing text on an
 * ordinary line, away from code fences, folds and container edges. If it
 * returns true the caller may reuse the previous scan unchanged. Anything
 * uncertain returns false and takes the full parser path.
 */
export function canReuseScannedDocument(
  scanned: ScannedDocument,
  changes: readonly ScanReuseChange[],
): boolean {
  if (changes.length === 0) return true;

  const nearStructure = (line: number): boolean => {
    // A blank line or blockquote marker one line away can join or split a
    // container. Be conservative around both sides of every structural range.
    for (const container of scanned.quotedProseBlocks) {
      if (line >= container.startLine - 1 && line <= container.endLine + 1) {
        return true;
      }
    }
    for (const container of scanned.listProseBlocks) {
      if (line >= container.startLine - 1 && line <= container.endLine + 1) {
        return true;
      }
    }
    for (const prose of scanned.proseFolds) {
      if (line >= prose.openLine - 1 && line <= prose.closeLine + 1) return true;
    }
    for (const block of scanned.blocks) {
      if (line >= block.openLine - 1 && line <= block.closeLine + 1) return true;
    }
    return false;
  };

  for (const change of changes) {
    if (change.line < 0) return false;
    if (
      FENCE_OR_DETAILS_LINE.test(change.oldText) ||
      FENCE_OR_DETAILS_LINE.test(change.newText)
    ) {
      return false;
    }
    if (containerPrefix(change.oldText) !== containerPrefix(change.newText)) {
      return false;
    }
    if (nearStructure(change.line)) return false;
  }
  return true;
}

function summaryTitle(value: string, fallback: string): string {
  // A summary is HTML text, so escape the three characters that could be read
  // as markup. Whitespace and newlines are collapsed into a single line.
  const clean = value
    .replace(/\r?\n/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  return clean || fallback;
}

/**
 * Wrap selected Markdown in a plain `<details><summary>` element. No line gets
 * a blockquote prefix and no code fence is added.
 */
export function buildFoldSnippet(
  selected: string,
  title: string,
  options: {
    placeholder?: string;
    initialOpen?: boolean;
    /** Markdown needs a blank line after the summary before block content. */
    blankAfterSummary?: boolean;
  } = {},
): string {
  const cleanTitle = summaryTitle(title, DEFAULT_TITLES.fold);
  const chosen =
    selected.trim().length > 0 ? selected : options.placeholder ?? "";
  const body = chosen
    .replace(/\r\n?/g, "\n")
    .replace(/^\n+|\n+$/g, "");
  const lines = [
    options.initialOpen === true ? "<details open>" : "<details>",
    `<summary>${cleanTitle}</summary>`,
  ];
  if (body.length > 0) {
    if (options.blankAfterSummary !== false) lines.push("");
    lines.push(body);
  }
  lines.push("</details>");
  return lines.join("\n");
}

export function countLines(source: string): number {
  if (source.length === 0) return 0;
  return source.split(/\r\n|\r|\n/).length;
}

/** A pasted block this size is likely to hurt the readability of a tutorial. */
export const PASTE_FOLD_MIN_LINES = 8;
export const PASTE_FOLD_MIN_CHARS = 500;

/** Whether pasted text is long enough to offer turning it into a fold. */
export function shouldSuggestFoldForPaste(source: string): boolean {
  const text = source.replace(/\r\n?/g, "\n").trim();
  if (text.length === 0) return false;
  return (
    countLines(text) >= PASTE_FOLD_MIN_LINES ||
    text.length >= PASTE_FOLD_MIN_CHARS
  );
}

/**
 * Locate the text that changed between the editor snapshots before and after
 * a paste. Callers should prefer their known insertion offset when the
 * pasted text also occurred before: a plain diff cannot disambiguate repeated
 * text in all cases.
 */
export function findPastedRange(
  before: string,
  after: string,
): { start: number; end: number } | null {
  if (before === after) return null;

  let prefix = 0;
  const commonLimit = Math.min(before.length, after.length);
  while (prefix < commonLimit && before[prefix] === after[prefix]) prefix += 1;

  let suffix = 0;
  const remaining = Math.min(before.length - prefix, after.length - prefix);
  while (
    suffix < remaining &&
    before[before.length - 1 - suffix] === after[after.length - 1 - suffix]
  ) {
    suffix += 1;
  }

  const start = prefix;
  const end = after.length - suffix;
  return end > start ? { start, end } : null;
}

/**
 * Keep generated `<details>` / `</details>` lines standalone when the inserted
 * block replaces a selection with surrounding text on the same line.
 */
export function isolateFoldInsertion(
  snippet: string,
  before: string,
  after: string,
): string {
  const prefix = before.length > 0 && !before.endsWith("\n") ? "\n" : "";
  const suffix = after.length > 0 && !after.startsWith("\n") ? "\n" : "";
  return `${prefix}${snippet}${suffix}`;
}

/** True when a document line, including its fences, is fenced code. */
export function isLineInFencedCode(documentText: string, line: number): boolean {
  if (!Number.isInteger(line) || line < 0) return false;
  return scanFencedCodeBlocks(documentText).some(
    (block) => line >= block.openLine && line <= block.closeLine,
  );
}

export function hashText(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

export function makeStateKey(
  sourcePath: string,
  lineStart: number | null | undefined,
  kind: string,
  source: string,
): string {
  return `${sourcePath}|${lineStart ?? "embedded"}|${kind}|${hashText(source)}`;
}

/**
 * Stable identity for a fold inside a code block. It deliberately excludes
 * the code text: in Live Preview, typing while a fold is open must not change
 * its identity and collapse the region mid-edit. Reading view and Live
 * Preview both use the block's zero-based opening-fence line.
 */
export function makeCodeFoldKey(
  sourcePath: string,
  lineStart: number | null | undefined,
  foldIndex: number,
  embeddedSource?: string,
): string {
  const scope =
    lineStart == null && embeddedSource !== undefined
      ? `embedded-${hashText(embeddedSource)}`
      : (lineStart ?? "embedded");
  return `${sourcePath}|${scope}|fold-${foldIndex}`;
}

/**
 * Stable identity for a top-level prose fold. The opening line is enough:
 * the scanner never returns two top-level folds with the same opening line,
 * and unlike the body text it does not change while a user edits the fold.
 */
export function makeProseFoldKey(
  sourcePath: string,
  openLine: number | null | undefined,
): string {
  return `${sourcePath}|${openLine ?? "embedded"}|prose`;
}

export function formatMeta(
  kind: FoldKind,
  lang: string | null,
  source: string,
  showLineCount: boolean,
  language: "zh" | "en" = "en",
): string {
  const parts: string[] = [];
  if (kind === "fold") {
    parts.push("Markdown");
  } else if (lang) {
    parts.push(lang);
  } else {
    parts.push(language === "zh" ? "纯文本" : "text");
  }

  if (showLineCount) {
    const lines = countLines(source);
    parts.push(
      language === "zh"
        ? `${lines} 行`
        : `${lines} ${lines === 1 ? "line" : "lines"}`,
    );
  }
  return parts.join(" · ");
}
