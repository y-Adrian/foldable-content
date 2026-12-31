import { describe, expect, it } from "vitest";
import {
  buildFoldEditorMarkdown,
  lineStartOffset,
  planFoldShortcutInsertion,
  resolveFoldEditorTarget,
  type FoldEditorResolveOptions,
} from "../src/foldEditor";

const options: FoldEditorResolveOptions = {
  defaultOpen: false,
  proseDefaultTitle: "折叠",
  codeDefaultTitle: "输出",
};

function replace(source: string, from: number, to: number, text: string): string {
  return source.slice(0, from) + text + source.slice(to);
}

describe("visual fold editor targets", () => {
  it("creates a standalone block from a cursor inside a paragraph", () => {
    const source = "Before text after";
    const at = source.indexOf("text");
    const target = resolveFoldEditorTarget(source, at, at, options);

    expect(target).toMatchObject({
      mode: "insert",
      kind: "prose",
      title: "折叠",
      body: "",
      open: false,
      leadingNewline: true,
      trailingNewline: true,
    });
    const markdown = buildFoldEditorMarkdown(target, {
      title: "More detail",
      body: "Hidden paragraph.",
      open: false,
    });
    expect(replace(source, target.from, target.to, markdown)).toBe(
      "Before \n<details>\n<summary>More detail</summary>\n\nHidden paragraph.\n</details>\ntext after",
    );
  });

  it("does not add blank lines when the cursor is already at a line boundary", () => {
    const source = "Intro\nAfter";
    const at = source.indexOf("After");
    const target = resolveFoldEditorTarget(source, at, at, options);

    expect(target.leadingNewline).toBe(false);
    expect(target.trailingNewline).toBe(true);
    const markdown = buildFoldEditorMarkdown(target, {
      title: "Fold",
      body: "Inside",
      open: false,
    });
    expect(replace(source, target.from, target.to, markdown)).toBe(
      "Intro\n<details>\n<summary>Fold</summary>\n\nInside\n</details>\nAfter",
    );
  });

  it("wraps a same-line selection as a block without eating adjacent text", () => {
    const source = "Before mid after";
    const from = source.indexOf("mid");
    const to = from + "mid".length;
    const target = resolveFoldEditorTarget(source, from, to, options);

    expect(target).toMatchObject({ mode: "insert", kind: "prose", body: "mid" });
    expect(target.leadingNewline).toBe(true);
    expect(target.trailingNewline).toBe(true);
    const markdown = buildFoldEditorMarkdown(target, {
      title: "Details",
      body: target.body,
      open: false,
    });
    expect(replace(source, target.from, target.to, markdown)).toBe(
      "Before \n<details>\n<summary>Details</summary>\n\nmid\n</details>\n after",
    );
  });

  it("wraps a selection inside a fenced block without inserting a prose blank line", () => {
    const source = [
      "```bash",
      "echo before",
      "MAGIC",
      "echo after",
      "```",
    ].join("\n");
    const from = source.indexOf("MAGIC");
    const to = from + "MAGIC".length;
    const target = resolveFoldEditorTarget(source, from, to, options);

    expect(target).toMatchObject({
      mode: "insert",
      kind: "code",
      title: "输出",
      body: "MAGIC",
    });
    const markdown = buildFoldEditorMarkdown(target, {
      title: "Output",
      body: target.body,
      open: false,
    });
    expect(replace(source, target.from, target.to, markdown)).toBe(
      [
        "```bash",
        "echo before",
        "<details>",
        "<summary>Output</summary>",
        "MAGIC",
        "</details>",
        "echo after",
        "```",
      ].join("\n"),
    );
  });

  it("loads and round-trips the innermost prose fold", () => {
    const source = [
      "Intro",
      "  <details open>",
      "  <summary>Old title</summary>",
      "",
      "  Some body",
      "  </details>",
      "Outro",
    ].join("\n");
    const target = resolveFoldEditorTarget(
      source,
      source.indexOf("Some body"),
      source.indexOf("Some body"),
      options,
    );

    expect(target).toMatchObject({
      mode: "edit-prose",
      kind: "prose",
      title: "Old title",
      body: "Some body",
      open: true,
      prefix: "  ",
      fallbackTitle: "折叠",
    });
    expect(target.from).toBe(source.indexOf("  <details open>"));
    expect(target.to).toBe(
      source.indexOf("  </details>") + "  </details>".length,
    );
    const markdown = buildFoldEditorMarkdown(target, {
      title: "New title",
      body: "- one\n- two",
      open: false,
    });
    expect(markdown).toBe(
      "  <details>\n  <summary>New title</summary>\n\n  - one\n  - two\n  </details>",
    );
    const next = replace(source, target.from, target.to, markdown);
    expect(next).toContain("Intro\n  <details>");
    expect(next).toContain("  </details>\nOutro");
  });

  it("picks the nested fold closest to the cursor", () => {
    const source = [
      "<details>",
      "<summary>Outer</summary>",
      "",
      "Outer intro",
      "<details>",
      "<summary>Inner</summary>",
      "",
      "Inner body",
      "</details>",
      "</details>",
    ].join("\n");
    const target = resolveFoldEditorTarget(
      source,
      source.indexOf("Inner body"),
      source.indexOf("Inner body"),
      options,
    );

    expect(target.mode).toBe("edit-prose");
    expect(target.title).toBe("Inner");
    expect(target.body).toBe("Inner body");
    expect(target.from).toBe(source.indexOf("<details>", 20));
    expect(target.to).toBe(source.indexOf("</details>") + "</details>".length);
  });

  it("edits a fold inside a list and restores its indentation", () => {
    const source = [
      "- Lead",
      "  <details>",
      "  <summary>List fold</summary>",
      "",
      "  Inner line",
      "  </details>",
      "- Tail",
    ].join("\n");
    const target = resolveFoldEditorTarget(
      source,
      source.indexOf("Inner line"),
      source.indexOf("Inner line"),
      options,
    );

    expect(target.mode).toBe("edit-prose");
    expect(target.prefix).toBe("  ");
    expect(target.body).toBe("Inner line");
    const markdown = buildFoldEditorMarkdown(target, {
      title: "List fold",
      body: "Inner line edited",
      open: false,
    });
    expect(markdown).toBe(
      "  <details>\n  <summary>List fold</summary>\n\n  Inner line edited\n  </details>",
    );
    expect(replace(source, target.from, target.to, markdown)).toContain(
      "- Tail",
    );
  });

  it("edits a fold inside a blockquote and restores a bare `>` on its blank line", () => {
    const source = [
      "> Before",
      "> <details>",
      "> <summary>Quote fold</summary>",
      ">",
      "> Inside quote",
      "> </details>",
      "> After",
    ].join("\n");
    const target = resolveFoldEditorTarget(
      source,
      source.indexOf("Inside quote"),
      source.indexOf("Inside quote"),
      options,
    );

    expect(target).toMatchObject({
      mode: "edit-prose",
      title: "Quote fold",
      body: "Inside quote",
      prefix: "> ",
    });
    const markdown = buildFoldEditorMarkdown(target, {
      title: "Quote fold",
      body: "Inside quote\n\nSecond paragraph",
      open: false,
    });
    expect(markdown).toBe(
      "> <details>\n> <summary>Quote fold</summary>\n>\n> Inside quote\n>\n> Second paragraph\n> </details>",
    );
    const next = replace(source, target.from, target.to, markdown);
    expect(next).toContain("> </details>\n> After");
  });

  it("edits a code fold inside a blockquote while keeping the quote marker", () => {
    const source = [
      "> ```bash",
      "> echo before",
      "> <details>",
      "> <summary>Output</summary>",
      "> hidden",
      "> </details>",
      "> echo after",
      "> ```",
    ].join("\n");
    const target = resolveFoldEditorTarget(
      source,
      source.indexOf("hidden"),
      source.indexOf("hidden"),
      options,
    );

    expect(target).toMatchObject({
      mode: "edit-code",
      title: "Output",
      body: "hidden",
      prefix: "> ",
    });
    const markdown = buildFoldEditorMarkdown(target, {
      title: "Output",
      body: "hidden changed",
      open: false,
    });
    expect(markdown).toBe(
      "> <details>\n> <summary>Output</summary>\n> hidden changed\n> </details>",
    );
  });

  it("handles CRLF offsets and code-fold language metadata", () => {
    const source = [
      "Intro",
      "```bash",
      "echo start",
      "<details open>",
      "<summary>Log</summary>",
      "old output",
      "</details>",
      "echo end",
      "```",
      "Outro",
    ].join("\r\n");
    const at = source.indexOf("old output");
    const target = resolveFoldEditorTarget(source, at, at, options);

    expect(target.mode).toBe("edit-code");
    expect(target.kind).toBe("code");
    expect(target.body).toBe("old output");
    expect(target.open).toBe(true);
    expect(target.codeLanguage).toBe("bash");
    expect(source.slice(target.from, target.to)).toBe(
      "<details open>\r\n<summary>Log</summary>\r\nold output\r\n</details>",
    );
  });
});

describe("lineStartOffset", () => {
  it("maps zero-based line numbers to offsets for LF and CRLF sources", () => {
    expect(lineStartOffset("one\ntwo\nthree", 0)).toBe(0);
    expect(lineStartOffset("one\ntwo\nthree", 1)).toBe(4);
    expect(lineStartOffset("one\ntwo\nthree", 2)).toBe(8);
    expect(lineStartOffset("one\r\ntwo\r\nthree", 1)).toBe(5);
  });

  it("clamps line numbers at both ends of the document", () => {
    expect(lineStartOffset("one\ntwo", -4)).toBe(0);
    expect(lineStartOffset("one\ntwo", 99)).toBe(4);
    expect(lineStartOffset("", 3)).toBe(0);
  });
});

describe("planFoldShortcutInsertion", () => {
  it("creates a fold at the end of a note and moves the cursor outside it", () => {
    const source = "Intro\n";
    const plan = planFoldShortcutInsertion(source, source.length, source.length, options);

    expect(plan).not.toBeNull();
    expect(plan).toMatchObject({ from: source.length, to: source.length, kind: "prose" });
    expect(plan!.insert).toBe("<details>\n<summary>折叠</summary>\n</details>\n");
    expect(plan!.openLine).toBe(1);
    expect(plan!.cursor).toBe(source.length + plan!.insert.length);
  });

  it("moves the cursor past a selection's closing tag so Live Preview can render it", () => {
    const source = "Before mid after";
    const from = source.indexOf("mid");
    const to = from + "mid".length;
    const plan = planFoldShortcutInsertion(source, from, to, options)!;
    const next = replace(source, plan.from, plan.to, plan.insert);

    expect(plan.kind).toBe("prose");
    expect(next).toBe(
      "Before \n<details>\n<summary>折叠</summary>\n\nmid\n</details>\n after",
    );
    expect(plan.openLine).toBe(1);
    expect(plan.cursor).toBeGreaterThan(next.indexOf("</details>"));
    expect(next.slice(plan.cursor)).toBe(" after");
  });

  it("counts the opening line correctly when the cursor splits a paragraph", () => {
    const source = "Before text after";
    const at = source.indexOf("text");
    const plan = planFoldShortcutInsertion(source, at, at, options)!;
    const next = replace(source, plan.from, plan.to, plan.insert);
    const lines = next.split("\n");

    expect(plan.kind).toBe("prose");
    expect(plan.openLine).toBe(1);
    expect(lines[plan.openLine]).toBe("<details>");
    expect(next.slice(plan.cursor)).toBe("text after");
    expect(plan.cursor).toBeGreaterThan(next.indexOf("</details>"));
  });

  it("counts CRLF lines and positions correctly", () => {
    const source = "Intro\r\nAfter";
    const at = source.indexOf("After");
    const plan = planFoldShortcutInsertion(source, at, at, options)!;
    const next = replace(source, plan.from, plan.to, plan.insert);
    const lines = next.split(/\r\n|\n|\r/);

    expect(plan.openLine).toBe(1);
    expect(lines[plan.openLine]).toBe("<details>");
    expect(plan.cursor).toBe(plan.from + plan.insert.length);
    expect(next.slice(plan.cursor)).toBe("After");
  });

  it("adds a blank line before the following block when there is none", () => {
    const source = "Intro\nAfter";
    const at = source.indexOf("\n");
    const plan = planFoldShortcutInsertion(source, at, at, options)!;
    const next = replace(source, plan.from, plan.to, plan.insert);

    expect(next).toBe(
      "Intro\n<details>\n<summary>折叠</summary>\n</details>\n\nAfter",
    );
    expect(plan.cursor).toBe(next.indexOf("After"));
    expect(plan.openLine).toBe(1);
  });

  it("reuses an existing blank line after the cursor", () => {
    const source = "Intro\n\nAfter";
    const at = source.indexOf("\n");
    const plan = planFoldShortcutInsertion(source, at, at, options)!;
    const next = replace(source, plan.from, plan.to, plan.insert);

    expect(next).toBe(
      "Intro\n<details>\n<summary>折叠</summary>\n</details>\n\nAfter",
    );
    expect(next.slice(plan.cursor)).toBe("\nAfter");
    expect(plan.cursor).toBeGreaterThan(next.indexOf("</details>"));
  });

  it("returns null when the cursor is inside an existing fold", () => {
    const source = "<details>\n<summary>Title</summary>\n\nBody\n</details>";
    const at = source.indexOf("Body");

    expect(planFoldShortcutInsertion(source, at, at, options)).toBeNull();
  });
});
