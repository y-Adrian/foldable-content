#!/usr/bin/env node
/**
 * Measure the pure parsers on a deterministic synthetic tutorial.
 *
 * This covers the work the plugin does before Obsidian lays out widgets; it is
 * deliberately small enough for CI. `FOLD_BENCH_BUDGET_MS` can raise the total
 * median budget on a very slow runner. Run `npm run build` first.
 */
import { build } from "esbuild";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { performance } from "node:perf_hooks";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const temp = await mkdtemp(path.join(tmpdir(), "foldable-content-bench-"));
const totalBudgetMs = Number(process.env.FOLD_BENCH_BUDGET_MS ?? 250);

try {
  const bundle = path.join(temp, "core.mjs");
  await build({
    absWorkingDir: root,
    entryPoints: ["src/core.ts"],
    bundle: true,
    format: "esm",
    platform: "node",
    outfile: bundle,
    logLevel: "silent",
  });
  const core = await import(pathToFileURL(bundle).href);

  function makeProse(count) {
    const lines = [];
    for (let i = 0; i < count; i += 1) {
      lines.push("<details>", `<summary>Output ${i}</summary>`, "");
      lines.push("Here is **details** content with `inline code`.", "- item a", "- item b", "");
      lines.push("</details>", "");
    }
    return lines.join("\n");
  }

  function makeCode(count) {
    const lines = [];
    for (let i = 0; i < count; i += 1) {
      lines.push("```bash");
      for (let j = 0; j < 20; j += 1) lines.push(`echo line ${j}`);
      lines.push("<details>", "<summary>output</summary>", "long line one", "long line two", "</details>");
      for (let j = 20; j < 40; j += 1) lines.push(`echo line ${j}`);
      lines.push("```", "");
    }
    return lines.join("\n");
  }

  function makeQuoted(count) {
    const lines = [];
    for (let i = 0; i < count; i += 1) {
      lines.push("> before", ">", "> <details>", "> <summary>Output</summary>", ">",
        "> content **bold**", ">", "> </details>", "> after", "");
    }
    return lines.join("\n");
  }

  function makeLists(count) {
    const lines = [];
    for (let i = 0; i < count; i += 1) {
      lines.push("- before", "  <details>", "  <summary>Output</summary>", "",
        "  content **bold**", "  </details>", "- after", "");
    }
    return lines.join("\n");
  }

  function measure(label, bytes, run) {
    for (let i = 0; i < 3; i += 1) run();
    const samples = [];
    for (let i = 0; i < 15; i += 1) {
      const start = performance.now();
      run();
      samples.push(performance.now() - start);
    }
    samples.sort((a, b) => a - b);
    const median = samples[Math.floor(samples.length / 2)];
    const worst = samples[samples.length - 1];
    console.log(
      `${label.padEnd(33)} ${String(bytes).padStart(8)} B  median ${median.toFixed(2).padStart(6)} ms  max ${worst.toFixed(2).padStart(6)} ms`,
    );
    return median;
  }

  const prose = makeProse(1000);
  const code = makeCode(400);
  const quoted = makeQuoted(100);
  const lists = makeLists(100);
  const mixed = [prose, code, quoted, lists].join("\n\n");
  const large = mixed.repeat(3);
  const reuseDocument = ["Plain caption line for same-line edits.", "", mixed].join("\n");
  const reuseScan = core.scanDocument(reuseDocument);
  let total = 0;
  total += measure("prose folds (outer)", prose.length, () => core.scanProseFolds(prose));
  total += measure("prose folds (nested)", prose.length, () => core.scanProseFolds(prose, "details", true));
  total += measure("fenced code blocks", code.length, () => core.scanFencedCodeBlocks(code));
  total += measure("blockquote prose containers", quoted.length, () => core.scanQuotedProseBlocks(quoted));
  total += measure("list prose containers", lists.length, () => core.scanListProseBlocks(lists));
  // Exercise the code path used by a Live Preview rebuild: all four scanners
  // over one document with one shared split/comment-mask preparation.
  total += measure("shared scanDocument (mixed)", mixed.length, () => core.scanDocument(mixed));

  // These are diagnostics for the per-edit path, not part of the parser budget.
  // A plain same-line edit uses the cheap reuse guard instead of another full
  // scanDocument call. Find one truly non-structural line in the mixed fixture.
  const mixedLines = reuseDocument.split("\n");
  let safeLine = -1;
  for (let i = 0; i < mixedLines.length; i += 1) {
    const text = mixedLines[i] ?? "";
    if (!text || !/[a-z]/i.test(text)) continue;
    if (core.canReuseScannedDocument(reuseScan, [{ line: i, oldText: text, newText: text }])) {
      safeLine = i;
      break;
    }
  }
  if (safeLine < 0) throw new Error("benchmark fixture has no reusable line");
  const safeText = mixedLines[safeLine] ?? "";
  const reuseChanges = [{ line: safeLine, oldText: safeText, newText: `${safeText} !` }];
  const edits = 1000;
  const reuseStart = performance.now();
  for (let i = 0; i < edits; i += 1) {
    if (!core.canReuseScannedDocument(reuseScan, reuseChanges)) {
      throw new Error("the benchmark's safe edit was rejected");
    }
  }
  const perEditUs = ((performance.now() - reuseStart) * 1000) / edits;
  console.log(
    `${"safe-reuse guard (1,000 edits)".padEnd(33)} ${String(reuseDocument.length).padStart(8)} B  ${perEditUs.toFixed(2).padStart(6)} µs/edit`,
  );
  const largeMedian = measure("shared scanDocument (large)", large.length, () => core.scanDocument(large));
  console.log(
    `Large document diagnostic: ${large.length} B in ${largeMedian.toFixed(2)} ms (not in the parser budget)`,
  );

  console.log(`\nCombined median: ${total.toFixed(2)} ms (budget ${totalBudgetMs} ms)`);
  if (!Number.isFinite(totalBudgetMs) || total > totalBudgetMs) {
    console.error("Parser benchmark exceeded the configured budget.");
    process.exitCode = 1;
  }
} finally {
  await rm(temp, { recursive: true, force: true });
}
