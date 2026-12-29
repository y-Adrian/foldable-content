import { EditorSelection, EditorState } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { scanDocument } from "../src/core";
import { LivePreviewController } from "../src/livePreview";

const source = [
  "Intro",
  "",
  "<details>",
  "<summary>Prose fold</summary>",
  "Body",
  "</details>",
  "",
  "```bash",
  "echo before",
  "<details>",
  "<summary>Code fold</summary>",
  "hidden",
  "</details>",
  "echo after",
  "```",
  "",
  "> before",
  ">",
  "> <details>",
  "> <summary>Quote fold</summary>",
  ">",
  "> inside",
  ">",
  "> </details>",
  "> after",
  "",
  "- lead",
  "  <details>",
  "  <summary>List fold</summary>",
  "",
  "  inside",
  "  </details>",
  "- tail",
  "",
  "After",
].join("\n");

const scanned = scanDocument(source);
const controller = new LivePreviewController(
  {} as ConstructorParameters<typeof LivePreviewController>[0],
);
const inspect = controller as unknown as {
  selectionLayout(
    state: EditorState,
    scanned: ReturnType<typeof scanDocument>,
  ): {
    containerBlocks: import("../src/core").ScannedMarkdownContainer[];
    containerIndex: { starts: number[]; maxEnds: number[] };
    touched: Set<string>;
    key: string;
  };
};

function stateForLines(
  ranges: Array<[fromLine: number, toLine?: number]>,
): EditorState {
  const plain = EditorState.create({
    doc: source,
    extensions: EditorState.allowMultipleSelections.of(true),
  });
  const selection = EditorSelection.create(
    ranges.map(([fromLine, toLine]) => {
      const from = plain.doc.line(fromLine).from;
      const to = toLine === undefined ? from : plain.doc.line(toLine).to;
      return EditorSelection.range(from, to);
    }),
  );
  return plain.update({ selection }).state;
}

function touchedAtLine(lineNumber: number): Set<string> {
  return inspect.selectionLayout(stateForLines([[lineNumber]]), scanned).touched;
}

function codeKey(): string {
  const block = scanned.blocks.find((candidate) => candidate.folds.length > 0);
  if (!block) throw new Error("fixture has no code fold");
  return `k${block.openLine}:0`;
}

describe("cached selection index", () => {
  it("finds nothing when the cursor is outside every fold", () => {
    expect(touchedAtLine(1)).toEqual(new Set());
    expect(touchedAtLine(16)).toEqual(new Set());
  });

  it("touches only the top-level prose fold under the cursor", () => {
    const prose = scanned.proseFolds[0];
    if (!prose) throw new Error("fixture has no prose fold");
    expect(touchedAtLine(prose.openLine + 3)).toEqual(
      new Set([`p${prose.openLine}:${prose.closeLine}`]),
    );
  });

  it("keeps code folds separately selectable from plain code lines", () => {
    const block = scanned.blocks.find((candidate) => candidate.folds.length > 0);
    if (!block) throw new Error("fixture has no code fold");
    expect(touchedAtLine(block.openLine + 1)).toEqual(new Set());
    expect(touchedAtLine(block.folds[0]!.bodyStartLine + 1)).toEqual(
      new Set([codeKey()]),
    );
  });

  it("replaces a whole container span, including its body", () => {
    const quote = scanned.quotedProseBlocks[0];
    if (!quote) throw new Error("fixture has no quote container");
    expect(touchedAtLine(quote.startLine + 1)).toEqual(
      new Set([`c${quote.startLine}:${quote.endLine}`]),
    );
    expect(touchedAtLine(quote.endLine)).toEqual(
      new Set([`c${quote.startLine}:${quote.endLine}`]),
    );
  });

  it("merges multiple cursors and a selection spanning several folds", () => {
    const prose = scanned.proseFolds[0];
    const block = scanned.blocks.find((candidate) => candidate.folds.length > 0);
    const quote = scanned.quotedProseBlocks[0];
    if (!prose || !block || !quote) throw new Error("incomplete fixture");

    const withCursors = inspect.selectionLayout(
      stateForLines([[prose.openLine + 3], [block.folds[0]!.bodyStartLine + 1]]),
      scanned,
    );
    expect(withCursors.touched).toEqual(
      new Set([`p${prose.openLine}:${prose.closeLine}`, codeKey()]),
    );

    const spanning = inspect.selectionLayout(
      stateForLines([[prose.openLine, quote.endLine]]),
      scanned,
    );
    expect(spanning.touched).toEqual(
      new Set([
        `p${prose.openLine}:${prose.closeLine}`,
        codeKey(),
        `c${quote.startLine}:${quote.endLine}`,
      ]),
    );
    expect(spanning.key).toBe([...spanning.touched].sort().join("|"));
  });

  it("reuses the static index for the same scan result", () => {
    const state = stateForLines([[1]]);
    const first = inspect.selectionLayout(state, scanned);
    const second = inspect.selectionLayout(state, scanned);
    expect(second.containerBlocks).toBe(first.containerBlocks);
    expect(second.containerIndex).toBe(first.containerIndex);
  });
});
