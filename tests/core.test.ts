import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getLanguage } from "obsidian";
import {
  DEFAULT_TITLES,
  buildFoldSnippet,
  canReuseScannedDocument,
  countLines,
  detailsSkeleton,
  findPastedRange,
  formatMeta,
  isLineInFencedCode,
  isolateFoldInsertion,
  makeCodeFoldKey,
  makeStateKey,
  normaliseCodeSource,
  normaliseLanguage,
  parseCodeBlock,
  parseDetailsOpening,
  scanDocument,
  scanFencedCodeBlocks,
  scanListProseBlocks,
  scanProseFolds,
  scanQuotedProseBlocks,
  shouldSuggestFoldForPaste,
  skeletonCursorPosition,
  summaryTitleRange,
} from "../src/core";
import {
  defaultTitle,
  dynamicText,
  foldActionLabel,
  getUiLanguage,
  t,
} from "../src/i18n";

vi.mock("obsidian", () => ({ getLanguage: vi.fn(() => "en") }));

describe("default titles", () => {
  it("keeps the literal lowercase fallback constant for parser defaults", () => {
    expect(DEFAULT_TITLES).toEqual({ fold: "details", "fold-code": "details" });
    expect(defaultTitle("fold")).toBe("details");
    expect(defaultTitle("fold-code")).toBe("details");
  });

  it("localizes a generated fallback title without changing explicit titles", () => {
    vi.mocked(getLanguage).mockReturnValue("zh-CN");
    expect(defaultTitle("fold")).toBe("详情");
    expect(defaultTitle("fold-code")).toBe("详情");

    vi.mocked(getLanguage).mockReturnValue("en");
    expect(defaultTitle("fold")).toBe("details");
    expect(defaultTitle("fold-code")).toBe("details");
  });
});

describe("parseDetailsOpening", () => {
  it("recognizes bare, open, and attributed details tags", () => {
    expect(parseDetailsOpening("<details>")).toEqual({
      explicitOpen: null,
      summary: null,
    });
    expect(parseDetailsOpening("  <details open>  ")).toEqual({
      explicitOpen: true,
      summary: null,
    });
    expect(parseDetailsOpening('<details class="wide" open="open">')).toEqual({
      explicitOpen: true,
      summary: null,
    });
    expect(parseDetailsOpening('<details data-open="no">')).toEqual({
      explicitOpen: null,
      summary: null,
    });
  });

  it("parses and sanitizes an inline summary", () => {
    expect(
      parseDetailsOpening("<details open><summary>Hello <code>world</code> &amp; more</summary>"),
    ).toEqual({
      explicitOpen: true,
      summary: "Hello world & more",
    });
    expect(parseDetailsOpening("<details><summary>A &lt; B</summary>")).toEqual({
      explicitOpen: null,
      summary: "A < B",
    });
    expect(parseDetailsOpening("<details><summary>   spaced   out   </summary>")).toEqual({
      explicitOpen: null,
      summary: "spaced out",
    });
  });

  it("rejects non-whole-line and malformed opening tags", () => {
    expect(parseDetailsOpening("text <details>")).toBeNull();
    expect(parseDetailsOpening("<details>ordinary text")).toBeNull();
    expect(parseDetailsOpening("</details>")).toBeNull();
    expect(parseDetailsOpening("<detail>")).toBeNull();
    expect(parseDetailsOpening("")).toBeNull();
  });
});

describe("summaryTitleRange", () => {
  it("selects only the text inside a summary tag", () => {
    const line = "<summary>Full build output</summary>";
    const range = summaryTitleRange(line, 100);
    expect(range.from - 100).toBe(line.indexOf("Full"));
    expect(line.slice(range.from - 100, range.to - 100)).toBe("Full build output");
  });

  it("handles attributes and tag casing", () => {
    const line = '<SUMMARY class="wide">Build log</SUMMARY>';
    const range = summaryTitleRange(line, 0);
    expect(line.slice(range.from, range.to)).toBe("Build log");
  });

  it("falls back to the end of the line when there is no explicit summary", () => {
    const line = "<details open>";
    const end = 20 + line.length;
    expect(summaryTitleRange(line, 20)).toEqual({ from: end, to: end });
  });
});

describe("detailsSkeleton", () => {
  it("expands a bare details opener into an empty summary and closing tag", () => {
    const result = detailsSkeleton("<details>");
    expect(result).toEqual({
      text: "<details>\n<summary></summary>\n\n</details>",
      cursor: 19,
    });
    expect(result?.text.slice(0, result?.cursor)).toBe("<details>\n<summary>");
  });

  it("keeps attributes and repeats indentation on each line", () => {
    const result = detailsSkeleton("  <details open class=\"wide\">");
    expect(result?.text).toBe(
      "  <details open class=\"wide\">\n  <summary></summary>\n\n  </details>",
    );
    expect(result && result.text.slice(0, result.cursor)).toBe(
      "  <details open class=\"wide\">\n  <summary>",
    );
  });

  it("matches case-insensitively and tolerates surrounding whitespace", () => {
    const result = detailsSkeleton("  <DETAILS open>  ");
    expect(result?.text).toContain("<DETAILS open>\n  <summary></summary>");
  });

  it("does not touch inline prose, completed folds, or self-closing tags", () => {
    expect(detailsSkeleton("Use <details>")).toBeNull();
    expect(detailsSkeleton("text <details> text")).toBeNull();
    expect(detailsSkeleton("<details><summary>Title</summary>")).toBeNull();
    expect(detailsSkeleton("<details>body")).toBeNull();
    expect(detailsSkeleton("<details/>")).toBeNull();
    expect(detailsSkeleton("<details open/>")).toBeNull();
    expect(detailsSkeleton("</details>")).toBeNull();
  });
});

describe("skeletonCursorPosition", () => {
  it("places the cursor inside the empty summary on the following line", () => {
    const skeleton = detailsSkeleton("<details>");
    expect(skeleton).not.toBeNull();
    if (!skeleton) return;
    expect(skeletonCursorPosition(skeleton, 7)).toEqual({ line: 8, ch: 9 });
    expect(skeleton.text.slice(0, skeleton.cursor)).toBe("<details>\n<summary>");
  });

  it("accounts for indentation on the summary line", () => {
    const skeleton = detailsSkeleton("    <details open>");
    expect(skeleton).not.toBeNull();
    if (!skeleton) return;
    expect(skeletonCursorPosition(skeleton, 3)).toEqual({ line: 4, ch: 13 });
  });
});

describe("normaliseLanguage", () => {
  it("lowercases, strips the Prism class prefix, and rejects invalid values", () => {
    expect(normaliseLanguage(" language-BASH ")).toBe("bash");
    expect(normaliseLanguage("c++")).toBe("c++");
    expect(normaliseLanguage("c#")).toBe("c#");
    expect(normaliseLanguage("a b")).toBeNull();
    expect(normaliseLanguage("")).toBeNull();
    expect(normaliseLanguage(null)).toBeNull();
    expect(normaliseLanguage("x".repeat(41))).toBeNull();
  });
});

describe("normaliseCodeSource", () => {
  it("removes exactly one trailing newline and normalises line endings", () => {
    expect(normaliseCodeSource("a\r\nb\r\n")).toBe("a\nb");
    expect(normaliseCodeSource("a\n\n")).toBe("a\n");
    expect(normaliseCodeSource("a")).toBe("a");
    expect(normaliseCodeSource("")).toBe("");
  });
});

describe("parseCodeBlock", () => {
  it("leaves an ordinary code block as one visible part", () => {
    const source = "const x = 1;\nconsole.log(x);";
    expect(parseCodeBlock(source, "详情")).toEqual({
      parts: [{ type: "code", text: source, startLine: 0 }],
      foldCount: 0,
      hasFold: false,
      cleanedSource: source,
    });
  });

  it("folds only the lines after summary and before the closing tag", () => {
    const source = [
      "visible before",
      "<details>",
      "<summary>完整输出</summary>",
      "User=demo",
      "ExecStart=/usr/bin/node server.js",
      "</details>",
      "visible after",
    ].join("\n");
    expect(parseCodeBlock(source, "详情")).toEqual({
      parts: [
        { type: "code", text: "visible before", startLine: 0 },
        {
          type: "fold",
          text: "User=demo\nExecStart=/usr/bin/node server.js",
          startLine: 3,
          openLine: 1,
          closeLine: 5,
          title: "完整输出",
          explicitOpen: null,
        },
        { type: "code", text: "visible after", startLine: 6 },
      ],
      foldCount: 1,
      hasFold: true,
      cleanedSource: [
        "visible before",
        "User=demo",
        "ExecStart=/usr/bin/node server.js",
        "visible after",
      ].join("\n"),
    });
  });

  it("supports several independent details folds with open, inline summary, and attributes", () => {
    const source = [
      "top",
      "<details open>",
      "<summary>first</summary>",
      "alpha",
      "</details>",
      "middle",
      "  <details class=\"wide\"><summary>Second &amp; more</summary>",
      "beta",
      "  </details>  ",
      "bottom",
    ].join("\n");
    const parsed = parseCodeBlock(source, "Details");
    expect(parsed.foldCount).toBe(2);
    expect(parsed.hasFold).toBe(true);
    expect(parsed.parts.map((part) => part.type)).toEqual([
      "code",
      "fold",
      "code",
      "fold",
      "code",
    ]);
    expect(parsed.parts[1]).toMatchObject({
      text: "alpha",
      startLine: 3,
      openLine: 1,
      closeLine: 4,
      title: "first",
      explicitOpen: true,
    });
    expect(parsed.parts[3]).toMatchObject({
      text: "beta",
      startLine: 7,
      openLine: 6,
      closeLine: 8,
      title: "Second & more",
      explicitOpen: null,
    });
    expect(parsed.cleanedSource).toBe("top\nalpha\nmiddle\nbeta\nbottom");
  });

  it("uses the supplied default title when summary is absent or empty", () => {
    expect(
      parseCodeBlock("<details>\nx\n</details>", "详情").parts[0],
    ).toMatchObject({ type: "fold", title: "详情", text: "x" });
    expect(
      parseCodeBlock("<details>\n<summary> \t </summary>\ny\n</details>", "详情")
        .parts[0],
    ).toMatchObject({ type: "fold", title: "详情", text: "y" });
  });

  it("keeps surrounding blank lines and the indentation of hidden code", () => {
    const source = [
      "",
      "<details>",
      "<summary>spaced</summary>",
      "  hidden",
      "</details>",
      "",
      "tail",
    ].join("\n");
    const parsed = parseCodeBlock(source);
    expect(parsed.parts).toEqual([
      { type: "code", text: "", startLine: 0 },
      {
        type: "fold",
        text: "  hidden",
        startLine: 3,
        openLine: 1,
        closeLine: 4,
        title: "spaced",
        explicitOpen: null,
      },
      { type: "code", text: "\ntail", startLine: 5 },
    ]);
    expect(parsed.cleanedSource).toBe("\n  hidden\n\ntail");
  });

  it("treats unclosed openings and orphan closings as ordinary code", () => {
    const unclosed = parseCodeBlock(
      "before\n<details>\n<summary>oops</summary>\nhidden",
    );
    expect(unclosed).toEqual({
      parts: [
        {
          type: "code",
          text: "before\n<details>\n<summary>oops</summary>\nhidden",
          startLine: 0,
        },
      ],
      foldCount: 0,
      hasFold: false,
      cleanedSource: "before\n<details>\n<summary>oops</summary>\nhidden",
    });
    expect(parseCodeBlock("</details>\nstill visible").foldCount).toBe(0);
  });

  it("keeps an unmatched opening and its tail visible after a completed fold", () => {
    const source = [
      "<details>",
      "<summary>first</summary>",
      "alpha",
      "</details>",
      "normal",
      "<details>",
      "<summary>never</summary>",
      "tail",
    ].join("\n");
    const parsed = parseCodeBlock(source);
    expect(parsed.foldCount).toBe(1);
    expect(parsed.parts[0]).toMatchObject({ type: "fold", text: "alpha" });
    expect(parsed.parts[1]).toEqual({
      type: "code",
      text: "normal\n<details>\n<summary>never</summary>\ntail",
      startLine: 4,
    });
    expect(parsed.cleanedSource).toBe(
      "alpha\nnormal\n<details>\n<summary>never</summary>\ntail",
    );
  });

  it("does not nest regions; an inner opening is hidden content", () => {
    const source = [
      "<details>",
      "<summary>outer</summary>",
      "<details>",
      "<summary>inner</summary>",
      "hidden",
      "</details>",
      "outside",
    ].join("\n");
    const parsed = parseCodeBlock(source);
    expect(parsed.foldCount).toBe(1);
    expect(parsed.parts[0]).toMatchObject({
      type: "fold",
      title: "outer",
      text: "<details>\n<summary>inner</summary>\nhidden",
      openLine: 0,
      closeLine: 5,
    });
    expect(parsed.parts[1]).toEqual({
      type: "code",
      text: "outside",
      startLine: 6,
    });
  });

  it("only reacts to whole-line details tags", () => {
    const source = [
      'const example = "<details>";',
      "// <details open>",
      "const summary = '<summary>inline</summary>';",
      "// </details>",
    ].join("\n");
    expect(parseCodeBlock(source).foldCount).toBe(0);
  });
});

describe("buildFoldSnippet", () => {
  it("builds a plain details/summary block with optional open attribute", () => {
    expect(buildFoldSnippet("hello", "Details")).toBe(
      "<details>\n<summary>Details</summary>\n\nhello\n</details>",
    );
    expect(buildFoldSnippet("hello", "详情", { initialOpen: true })).toBe(
      "<details open>\n<summary>详情</summary>\n\nhello\n</details>",
    );
    expect(buildFoldSnippet("hello", "Details", { initialOpen: false })).toBe(
      "<details>\n<summary>Details</summary>\n\nhello\n</details>",
    );
    const snippet = buildFoldSnippet("hello", "Details");
    expect(snippet).not.toContain("```");
    expect(snippet).not.toContain("<!--");
    expect(snippet).not.toMatch(/^>/m);
  });

  it("leaves selected Markdown lines and fences exactly as selected", () => {
    const markdown = "intro\n\n```bash\necho hi\n```\noutro";
    expect(buildFoldSnippet(markdown, "日志")).toBe(
      [
        "<details>",
        "<summary>日志</summary>",
        "",
        "intro",
        "",
        "```bash",
        "echo hi",
        "```",
        "outro",
        "</details>",
      ].join("\n"),
    );
  });

  it("uses the placeholder for a whitespace-only selection and omits an empty body", () => {
    expect(
      buildFoldSnippet("  \n", "详情", { placeholder: "在这里写入内容" }),
    ).toBe(
      "<details>\n<summary>详情</summary>\n\n在这里写入内容\n</details>",
    );
    expect(buildFoldSnippet("", "详情")).toBe(
      "<details>\n<summary>详情</summary>\n</details>",
    );
  });

  it("normalises line endings and outer blank lines without touching indentation", () => {
    expect(buildFoldSnippet("one\r\ntwo\r\n\r\n", "Long\nTitle")).toBe(
      "<details>\n<summary>Long Title</summary>\n\none\ntwo\n</details>",
    );
    expect(buildFoldSnippet("  indented\n", "T")).toBe(
      "<details>\n<summary>T</summary>\n\n  indented\n</details>",
    );
  });

  it("escapes HTML in the title and falls back for a whitespace-only title", () => {
    expect(buildFoldSnippet("x", "<A & B>")).toBe(
      "<details>\n<summary>&lt;A &amp; B&gt;</summary>\n\nx\n</details>",
    );
    expect(buildFoldSnippet("x", "a --> b")).toBe(
      "<details>\n<summary>a --&gt; b</summary>\n\nx\n</details>",
    );
    expect(buildFoldSnippet("x", "   ")).toBe(
      "<details>\n<summary>details</summary>\n\nx\n</details>",
    );
  });

  it("can omit the blank line after the summary for a code-block fold", () => {
    const snippet = buildFoldSnippet("echo hi", "Output", {
      blankAfterSummary: false,
    });
    expect(snippet).toBe(
      "<details>\n<summary>Output</summary>\necho hi\n</details>",
    );
    expect(parseCodeBlock(snippet)).toMatchObject({
      foldCount: 1,
      cleanedSource: "echo hi",
    });
  });
});

describe("clipboard paste helpers", () => {
  it("suggests a fold for text with at least 8 lines or 500 characters", () => {
    expect(shouldSuggestFoldForPaste("")).toBe(false);
    expect(shouldSuggestFoldForPaste("  \n\t")).toBe(false);
    expect(shouldSuggestFoldForPaste("one\ntwo")).toBe(false);
    expect(shouldSuggestFoldForPaste(Array(7).fill("x").join("\n"))).toBe(false);
    expect(shouldSuggestFoldForPaste(Array(8).fill("x").join("\n"))).toBe(true);
    expect(shouldSuggestFoldForPaste("x".repeat(499))).toBe(false);
    expect(shouldSuggestFoldForPaste("x".repeat(500))).toBe(true);
    expect(shouldSuggestFoldForPaste("one\r\ntwo\r\nthree\r\nfour\r\nfive\r\nsix\r\nseven\r\neight")).toBe(
      true,
    );
  });

  it("finds an insertion or a selection replacement by its difference", () => {
    expect(findPastedRange("abcdef", "abcHELLOdef")).toEqual({
      start: 3,
      end: 8,
    });
    expect(findPastedRange("aa old zz", "aa new zz")).toEqual({
      start: 3,
      end: 6,
    });
    expect(findPastedRange("same", "same")).toBeNull();
    expect(findPastedRange("abc", "abc")).toBeNull();
  });

  it("puts the opening and closing fold tags on their own lines", () => {
    const snippet = "<details>\n<summary>T</summary>\n\nx\n</details>";
    expect(isolateFoldInsertion(snippet, "Intro", "")).toBe(`\n${snippet}`);
    expect(isolateFoldInsertion(snippet, "", "Outro")).toBe(`${snippet}\n`);
    expect(isolateFoldInsertion(snippet, "line\n", "\nnext")).toBe(snippet);
    expect(isolateFoldInsertion(snippet, "", "\nnext")).toBe(snippet);
    expect(isolateFoldInsertion(snippet, "line\n", "")).toBe(snippet);
  });

  it("recognises when the insertion line is inside a fenced code block", () => {
    const documentText = [
      "# Note",
      "```bash",
      "echo before",
      "echo after",
      "```",
      "outside",
    ].join("\n");
    expect(isLineInFencedCode(documentText, 1)).toBe(true);
    expect(isLineInFencedCode(documentText, 3)).toBe(true);
    expect(isLineInFencedCode(documentText, 5)).toBe(false);
    expect(isLineInFencedCode("text only", 0)).toBe(false);
    expect(isLineInFencedCode(documentText, -1)).toBe(false);
  });
});

describe("scanProseFolds", () => {
  it("finds a details fold, trims edge blank lines, and keeps inner blanks", () => {
    const doc = [
      "# Tutorial",
      "",
      "<details>",
      "<summary>完整日志</summary>",
      "",
      "first **paragraph**",
      "",
      "- item one",
      "- item two",
      "",
      "</details>",
      "after",
    ].join("\n");
    expect(scanProseFolds(doc)).toEqual([
      {
        openLine: 2,
        closeLine: 10,
        title: "完整日志",
        explicitOpen: null,
        body: "first **paragraph**\n\n- item one\n- item two",
      },
    ]);
  });

  it("parses open, inline summary, entities, indentation, and a localized default title", () => {
    const doc = [
      "  <details open><summary>Open <b>now</b></summary>",
      "x",
      "</details>",
      "<details>",
      "<summary>Closed &amp; safe</summary>",
      "y",
      "</details>",
      "<details>",
      "z",
      "</details>",
    ].join("\n");
    expect(
      scanProseFolds(doc, "详情").map(({ title, explicitOpen, body }) => ({
        title,
        explicitOpen,
        body,
      })),
    ).toEqual([
      { title: "Open now", explicitOpen: true, body: "x" },
      { title: "Closed & safe", explicitOpen: null, body: "y" },
      { title: "详情", explicitOpen: null, body: "z" },
    ]);
  });

  it("ignores tags inside fenced code and keeps a fence in the body inert", () => {
    const outside = [
      "```md",
      "<details>",
      "<summary>fake</summary>",
      "fake body",
      "</details>",
      "```",
      "<details>",
      "<summary>real</summary>",
      "body",
      "</details>",
    ].join("\n");
    const found = scanProseFolds(outside);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({
      openLine: 6,
      closeLine: 9,
      title: "real",
      body: "body",
    });

    const fenceInBody = [
      "<details>",
      "<summary>Outer</summary>",
      "```markdown",
      "</details>",
      "```",
      "still hidden",
      "</details>",
      "visible",
    ].join("\n");
    expect(scanProseFolds(fenceInBody)).toEqual([
      {
        openLine: 0,
        closeLine: 6,
        title: "Outer",
        explicitOpen: null,
        body: "```markdown\n</details>\n```\nstill hidden",
      },
    ]);
  });

  it("requires whole-line tags and returns only the outermost nested fold", () => {
    const doc = [
      "inline <details> text",
      "<details>",
      "<summary>Outer</summary>",
      "outer before",
      "<details open>",
      "<summary>Inner</summary>",
      "hidden",
      "</details>",
      "after inner",
      "</details>",
      "outside",
    ].join("\n");
    const folds = scanProseFolds(doc);
    expect(folds).toHaveLength(1);
    expect(folds[0]).toMatchObject({
      openLine: 1,
      closeLine: 9,
      title: "Outer",
      explicitOpen: null,
      body:
        "outer before\n<details open>\n<summary>Inner</summary>\nhidden\n</details>\nafter inner",
    });
    expect(
      scanProseFolds(doc, undefined, true).map((fold) => [
        fold.openLine,
        fold.closeLine,
        fold.title,
      ]),
    ).toEqual([
      [1, 9, "Outer"],
      [4, 7, "Inner"],
    ]);
  });

  it("ignores unmatched openings and orphan closings, then still finds a later fold", () => {
    expect(
      scanProseFolds(["before", "<details>", "<summary>never</summary>", "tail"].join("\n")),
    ).toEqual([]);
    expect(
      scanProseFolds(["</details>", "still visible"].join("\n")),
    ).toEqual([]);
    const later = scanProseFolds(
      [
        "</details>",
        "middle",
        "<details>",
        "<summary>later</summary>",
        "x",
        "</details>",
        "after",
      ].join("\n"),
    );
    expect(later).toHaveLength(1);
    expect(later[0]).toMatchObject({
      openLine: 2,
      closeLine: 5,
      title: "later",
      body: "x",
    });
  });

  it("skips YAML frontmatter and an unclosed fence, and normalises CRLF", () => {
    const doc = [
      "---",
      'title: "<details>"',
      "---",
      "",
      "<details>",
      "<summary>Windows</summary>",
      "line one",
      "line two",
      "</details>",
    ].join("\r\n");
    const folds = scanProseFolds(doc);
    expect(folds).toHaveLength(1);
    expect(folds[0]).toMatchObject({
      title: "Windows",
      explicitOpen: null,
      body: "line one\nline two",
    });
    expect(
      scanProseFolds(
        [
          "```bash",
          "<details>",
          "<summary>hidden</summary>",
          "x",
          "</details>",
          "never closed",
        ].join("\n"),
      ),
    ).toEqual([]);
  });

  it("ignores fold-like markup in indented code samples", () => {
    const doc = [
      "## Example",
      "",
      "    <details>",
      "    <summary>example only</summary>",
      "    </details>",
      "",
      "<details>",
      "<summary>Real fold</summary>",
      "",
      "    </details>",
      "",
      "</details>",
      "after",
    ].join("\n");
    const folds = scanProseFolds(doc);
    expect(folds).toHaveLength(1);
    expect(folds[0]).toMatchObject({
      openLine: 6,
      closeLine: 11,
      title: "Real fold",
    });
    expect(folds[0]?.body).toContain("    </details>");
  });

  it("ignores fold markup inside HTML comments, including commented-out fences", () => {
    const doc = [
      "<!--",
      "<details>",
      "<summary>hidden</summary>",
      "hidden body",
      "</details>",
      "-->",
      "text <!-- <details><summary>inline</summary> --> between",
      "<!--",
      "```md",
      "<details>",
      "<summary>fenced inside comment</summary>",
      "</details>",
      "```",
      "-->",
      "<details>",
      "<summary>Real fold</summary>",
      "visible",
      "</details>",
    ].join("\n");
    expect(scanProseFolds(doc)).toEqual([
      {
        openLine: 14,
        closeLine: 17,
        title: "Real fold",
        explicitOpen: null,
        body: "visible",
      },
    ]);
  });
});

describe("scanQuotedProseBlocks", () => {
  it("returns the whole blockquote, including prefixes, when it contains a fold", () => {
    const lines = [
      "Before.",
      "",
      "> Quote lead",
      ">",
      "> <details open>",
      "> <summary>Quote fold</summary>",
      ">",
      "> Inside **bold**.",
      "> </details>",
      ">",
      "> Quote tail.",
      "",
      "After.",
    ];
    expect(scanQuotedProseBlocks(lines.join("\n"))).toEqual([
      {
        startLine: 2,
        endLine: 10,
        source: lines.slice(2, 11).join("\n"),
      },
    ]);
  });

  it("finds folds in a Callout, in a list, and at a nested quote depth", () => {
    const callout = [
      "> [!note] Callout",
      "> - lead",
      ">   <details open>",
      ">   <summary>List fold</summary>",
      ">   inside",
      ">   </details>",
      "> - tail",
    ].join("\n");
    expect(scanQuotedProseBlocks(callout)).toHaveLength(1);

    const nestedQuote = [
      ">> <details>",
      ">> <summary>Nested quote fold</summary>",
      ">> inside",
      ">> </details>",
    ].join("\n");
    expect(scanQuotedProseBlocks(nestedQuote)).toEqual([
      {
        startLine: 0,
        endLine: 3,
        source: nestedQuote,
      },
    ]);
  });

  it("ignores ordinary quotes and quote-like code samples", () => {
    const doc = [
      "```md",
      "> <details>",
      "> <summary>fenced sample</summary>",
      "> </details>",
      "```",
      "",
      "> ordinary quote",
      "",
      "> <details>",
      "> <summary>real</summary>",
      "> body",
      "> </details>",
    ].join("\n");
    expect(scanQuotedProseBlocks(doc)).toEqual([
      {
        startLine: 8,
        endLine: 11,
        source: doc.split("\n").slice(8, 12).join("\n"),
      },
    ]);
  });

  it("finds blockquoted code fences that contain a code-block fold", () => {
    const lines = [
      "> ```bash",
      "> echo before",
      "> <details open>",
      "> <summary>quoted log</summary>",
      "> quoted hidden",
      "> </details>",
      "> echo after",
      "> ```",
      "",
      "> ```bash",
      "> no fold here",
      "> ```",
    ];
    expect(scanQuotedProseBlocks(lines.join("\n"))).toEqual([
      {
        startLine: 0,
        endLine: 7,
        source: lines.slice(0, 8).join("\n"),
      },
    ]);
  });
});

describe("scanListProseBlocks", () => {
  it("returns the whole list block containing an indented fold", () => {
    const lines = [
      "Intro.",
      "",
      "- List lead",
      "  <details open>",
      "  <summary>List fold</summary>",
      "",
      "  inside **bold**",
      "  </details>",
      "- List tail",
      "",
      "After.",
    ];
    expect(scanListProseBlocks(lines.join("\n"))).toEqual([
      {
        startLine: 2,
        endLine: 8,
        source: lines.slice(2, 9).join("\n"),
      },
    ]);
  });

  it("merges multiple folds in one list into a single non-overlapping block", () => {
    const lines = [
      "- List lead",
      "  <details>",
      "  <summary>First</summary>",
      "  one",
      "  </details>",
      "- Second lead",
      "  <details>",
      "  <summary>Second</summary>",
      "  two",
      "  </details>",
      "- List tail",
    ];
    const blocks = scanListProseBlocks(lines.join("\n"));
    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toMatchObject({ startLine: 0, endLine: 10 });
    expect(blocks[0]?.source).toBe(lines.join("\n"));
  });

  it("does not treat indented code or ordinary indented paragraphs as lists", () => {
    const code = [
      "    <details>",
      "    <summary>Indented code</summary>",
      "    not a fold",
      "    </details>",
    ].join("\n");
    const paragraph = [
      "Paragraph.",
      "  <details>",
      "  <summary>Indented paragraph</summary>",
      "  body",
      "  </details>",
    ].join("\n");
    expect(scanProseFolds(paragraph)).toHaveLength(1);
    expect(scanListProseBlocks(code)).toEqual([]);
    expect(scanListProseBlocks(paragraph)).toEqual([]);
  });
});

describe("source helpers", () => {
  it("counts source lines, including a single empty source as zero", () => {
    expect(countLines("")).toBe(0);
    expect(countLines("one")).toBe(1);
    expect(countLines("one\ntwo")).toBe(2);
    expect(countLines("one\r\ntwo\r\n")).toBe(3);
  });

  it("formats localized metadata used by code-fold headers", () => {
    expect(formatMeta("fold-code", "bash", "a", false, "en")).toBe("bash");
    expect(formatMeta("fold-code", null, "a\nb\nc", true, "en")).toBe(
      "text · 3 lines",
    );
    expect(formatMeta("fold-code", "python", "x", true, "zh")).toBe("python · 1 行");
    expect(formatMeta("fold-code", null, "x", false, "zh")).toBe("纯文本");
  });

  it("produces deterministic keys that distinguish source, line and region kind", () => {
    const a = makeStateKey("note.md", 4, "code-region-0", "same");
    expect(a).toBe(makeStateKey("note.md", 4, "code-region-0", "same"));
    expect(a).not.toBe(makeStateKey("note.md", 5, "code-region-0", "same"));
    expect(a).not.toBe(makeStateKey("note.md", 4, "code-region-1", "same"));
    expect(a).not.toBe(makeStateKey("other.md", 4, "code-region-0", "same"));
    expect(makeStateKey("note.md", null, "code-region-0", "x")).toContain(
      "|embedded|",
    );
  });
});

describe("scanFencedCodeBlocks", () => {
  it("maps closed folds to absolute document lines and keeps one block per fence", () => {
    const doc = [
      "# Title",
      "```bash",
      "echo before",
      "<details>",
      "<summary>输出</summary>",
      "echo hidden",
      "</details>",
      "echo after",
      "```",
      "between blocks",
      "~~~~ json",
      "<details open>",
      "<summary>response</summary>",
      "{}",
      "</details>",
      "~~~~",
      "```ts",
      "const noFolds = true",
      "```",
    ].join("\n");
    const blocks = scanFencedCodeBlocks(doc);
    expect(blocks).toHaveLength(3);
    expect(blocks[0]).toMatchObject({
      openLine: 1,
      closeLine: 8,
      language: "bash",
      cleanedSource: "echo before\necho hidden\necho after",
    });
    expect(blocks[0]?.folds).toEqual([
      {
        index: 0,
        openLine: 3,
        bodyStartLine: 5,
        closeLine: 6,
        title: "输出",
        text: "echo hidden",
        explicitOpen: null,
      },
    ]);
    expect(blocks[1]).toMatchObject({ openLine: 10, closeLine: 15, language: "json" });
    expect(blocks[1]?.folds[0]).toMatchObject({
      openLine: 11,
      bodyStartLine: 13,
      closeLine: 14,
      explicitOpen: true,
      title: "response",
    });
    expect(blocks[2]).toMatchObject({ language: "ts", folds: [] });
  });

  it("uses the localized title, normalizes CRLF, and skips an unclosed fence", () => {
    const doc = [
      "~~~~",
      "<details>",
      "line",
      "</details>",
      "~~~~",
      "```",
      "<details>",
      "<summary>unclosed</summary>",
    ].join("\r\n");
    const blocks = scanFencedCodeBlocks(doc, "代码");
    expect(blocks).toHaveLength(1);
    expect(blocks[0]?.language).toBeNull();
    expect(blocks[0]?.folds[0]).toMatchObject({
      title: "代码",
      text: "line",
      explicitOpen: null,
    });
  });

  it("does not mistake backtick info strings, indented text, or callout internals for fences", () => {
    const doc = [
      "Inline ```not a fence``` here",
      "    ```bash",
      "    <details>",
      "    <summary>x</summary>",
      "    y",
      "    </details>",
      "    ```",
      "> ```bash",
      "> <details>",
      "> <summary>x</summary>",
      "> y",
      "> </details>",
      "> ```",
    ].join("\n");
    expect(scanFencedCodeBlocks(doc)).toEqual([]);
  });

  it("ignores fenced code blocks inside HTML comments", () => {
    const doc = [
      "<!--",
      "```bash",
      "<details>",
      "<summary>not real</summary>",
      "hidden",
      "</details>",
      "```",
      "-->",
      "```bash",
      "<details>",
      "<summary>real</summary>",
      "shown",
      "</details>",
      "```",
    ].join("\n");
    const blocks = scanFencedCodeBlocks(doc);
    expect(blocks).toHaveLength(1);
    expect(blocks[0]?.openLine).toBe(8);
    expect(blocks[0]?.folds[0]?.title).toBe("real");
  });

  it("keeps multiple folds in their authored order with unique stable keys", () => {
    const doc = [
      "```",
      "a",
      "<details>",
      "<summary>first</summary>",
      "hidden one",
      "</details>",
      "b",
      "<details open>",
      "<summary>second</summary>",
      "hidden two",
      "</details>",
      "c",
      "```",
    ].join("\n");
    const folds = scanFencedCodeBlocks(doc)[0]?.folds ?? [];
    expect(
      folds.map((fold) => [fold.index, fold.openLine, fold.closeLine, fold.title]),
    ).toEqual([
      [0, 2, 5, "first"],
      [1, 7, 10, "second"],
    ]);
    expect(makeCodeFoldKey("note.md", 0, 0)).toBe("note.md|0|fold-0");
    expect(makeCodeFoldKey("note.md", 0, 0)).not.toBe(makeCodeFoldKey("note.md", 0, 1));
    expect(makeCodeFoldKey("note.md", null, 1)).toBe("note.md|embedded|fold-1");
    expect(makeCodeFoldKey("note.md", null, 1, "first")).not.toBe(
      makeCodeFoldKey("note.md", null, 1, "second"),
    );
  });
});

describe("UI language selection", () => {
  const mockedGetLanguage = vi.mocked(getLanguage);

  afterEach(() => {
    mockedGetLanguage.mockReturnValue("en");
  });

  it("selects Chinese for Chinese locales and English for other locales", () => {
    for (const locale of ["zh", "zh-CN", "zh-TW", "zh-Hant"]) {
      mockedGetLanguage.mockReturnValue(locale);
      expect(getUiLanguage()).toBe("zh");
      expect(t("中文", "English")).toBe("中文");
    }

    for (const locale of ["en", "en-GB", "fr", ""]) {
      mockedGetLanguage.mockReturnValue(locale);
      expect(getUiLanguage()).toBe("en");
      expect(t("中文", "English")).toBe("English");
    }
  });

  it("switches every dynamic label between Chinese and English", () => {
    mockedGetLanguage.mockReturnValue("zh-CN");
    expect(dynamicText()).toEqual({
      copyCode: "复制完整代码",
      copyFold: "复制折叠内容",
      collapseFold: "折叠",
      expandFold: "展开",
      editFold: "编辑折叠源码",
      copied: "已复制",
      copyFailed: "复制失败，请手动选择文本",
      placeholder: "在这里写入要折叠的内容",
    });
    expect(foldActionLabel(true, "完整输出")).toBe("折叠：完整输出");
    expect(foldActionLabel(false, "完整输出")).toBe("展开：完整输出");

    mockedGetLanguage.mockReturnValue("en");
    expect(dynamicText()).toEqual({
      copyCode: "Copy full code",
      copyFold: "Copy folded content",
      collapseFold: "Collapse",
      expandFold: "Expand",
      editFold: "Edit fold source",
      copied: "Copied",
      copyFailed: "Could not copy — select the text manually",
      placeholder: "Write the content to fold here",
    });
    expect(foldActionLabel(true, "Full output")).toBe("Collapse Full output");
    expect(foldActionLabel(false, "Full output")).toBe("Expand Full output");
  });
});

describe("scanDocument", () => {
  const mixed = [
    "Before.",
    "",
    "<details>",
    "<summary>Outer</summary>",
    "",
    "Body with a nested fold:",
    "",
    "  <details>",
    "  <summary>Inner</summary>",
    "  Hidden.",
    "  </details>",
    "",
    "</details>",
    "",
    "> quote lead",
    ">",
    "> <details>",
    "> <summary>Quoted</summary>",
    ">",
    "> quoted body",
    "> </details>",
    "",
    "- list lead",
    "  <details>",
    "  <summary>Listed</summary>",
    "",
    "  listed body",
    "  </details>",
    "- list tail",
    "",
    "```bash",
    "echo before",
    "<details>",
    "<summary>Code fold</summary>",
    "hidden output",
    "</details>",
    "echo after",
    "```",
  ].join("\n");

  it("returns exactly the same results as the individual scanners", () => {
    const result = scanDocument(mixed);
    expect(result.blocks).toEqual(scanFencedCodeBlocks(mixed));
    expect(result.proseFolds).toEqual(scanProseFolds(mixed));
    expect(result.quotedProseBlocks).toEqual(scanQuotedProseBlocks(mixed));
    expect(result.listProseBlocks).toEqual(scanListProseBlocks(mixed));
  });

  it("keeps the separate prose and code fallback titles", () => {
    const anon = [
      "<details>",
      "<summary></summary>",
      "body",
      "</details>",
      "",
      "```text",
      "<details>",
      "<summary></summary>",
      "hidden",
      "</details>",
      "```",
    ].join("\n");
    const result = scanDocument(anon, "正文", "代码");
    expect(result.proseFolds[0]?.title).toBe("正文");
    expect(result.blocks[0]?.folds[0]?.title).toBe("代码");
  });
});

describe("canReuseScannedDocument", () => {
  const source = [
    "Introduction",
    "",
    "<details>",
    "<summary>Output</summary>",
    "The **body** stays rendered.",
    "</details>",
    "",
    "Closing paragraph",
  ].join("\n");
  const scanned = scanDocument(source);

  it("reuses the scan for a text edit on an unrelated line", () => {
    expect(
      canReuseScannedDocument(scanned, [
        { line: 0, oldText: "Introduction", newText: "A longer introduction" },
        { line: 7, oldText: "Closing paragraph", newText: "Closing sentence" },
      ]),
    ).toBe(true);
    expect(canReuseScannedDocument(scanned, [])).toBe(true);
  });

  it("does not reuse an edit inside the fold or its adjacent boundaries", () => {
    for (const line of [1, 2, 3, 4, 5, 6]) {
      const oldText = source.split("\n")[line] ?? "";
      expect(
        canReuseScannedDocument(scanned, [
          { line, oldText, newText: `${oldText} changed` },
        ]),
      ).toBe(false);
    }
  });

  it("does not reuse when the edit can change a marker or container prefix", () => {
    expect(
      canReuseScannedDocument(scanned, [
        { line: 7, oldText: "Closing paragraph", newText: "<details>" },
      ]),
    ).toBe(false);
    expect(
      canReuseScannedDocument(scanned, [
        { line: 7, oldText: "Closing paragraph", newText: "```bash" },
      ]),
    ).toBe(false);
    expect(
      canReuseScannedDocument(scanned, [
        { line: 0, oldText: "Introduction", newText: "> Introduction" },
      ]),
    ).toBe(false);
    expect(
      canReuseScannedDocument(scanned, [
        { line: 0, oldText: "Introduction", newText: "<!-- note" },
      ]),
    ).toBe(false);
  });

  it("does not reuse edits inside a fenced code block", () => {
    const codeSource = [
      "Before",
      "",
      "```bash",
      "echo one",
      "<details>",
      "<summary>Output</summary>",
      "hidden",
      "</details>",
      "echo two",
      "```",
      "",
      "After",
    ].join("\n");
    const codeScan = scanDocument(codeSource);
    expect(
      canReuseScannedDocument(codeScan, [
        { line: 3, oldText: "echo one", newText: "echo three" },
      ]),
    ).toBe(false);
    expect(
      canReuseScannedDocument(codeScan, [
        { line: 11, oldText: "After", newText: "After edit" },
      ]),
    ).toBe(true);
  });
});

describe("plugin metadata", () => {
  it("declares mobile support in the manifest", () => {
    const manifest = JSON.parse(
      readFileSync(new URL("../manifest.json", import.meta.url), "utf8"),
    ) as { isDesktopOnly?: boolean };
    expect(manifest.isDesktopOnly).toBe(false);
  });
});
