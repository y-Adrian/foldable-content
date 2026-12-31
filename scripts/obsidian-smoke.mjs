#!/usr/bin/env node
/**
 * Reusable desktop smoke check for Foldable Content.
 *
 * It drives an already-running Obsidian desktop instance over the Chrome
 * DevTools Protocol. Bring a disposable vault with the built plugin enabled,
 * launch Obsidian with a debugging port, then run this script:
 *
 *   npm run build
 *   node scripts/obsidian-smoke.mjs --port 9222
 *
 * Obsidian must be started with `--remote-debugging-port=9222` (and preferably
 * a throwaway `--user-data-dir`). The script creates a temporary
 * `Foldable Smoke` folder in the active vault, exercises Reading view and
 * Live Preview, restores the previously active file, and removes the folder.
 * Do not point it at a vault you cannot safely modify.
 *
 * Exit code 0 means every assertion passed. A failed assertion prints the
 * check name, the failing condition, and exits with code 1.
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FIXTURE_DIR = path.join(ROOT, "tests", "fixtures", "obsidian-smoke");
const FOLDER = "Foldable Smoke";

function argument(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

const port = Number(argument("--port") ?? process.env.OBSIDIAN_DEBUG_PORT ?? 9222);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error("Expected --port <1-65535> or OBSIDIAN_DEBUG_PORT");
  process.exit(2);
}

const fixtureNames = (await readdir(FIXTURE_DIR))
  .filter((name) => name.endsWith(".md"))
  .sort();
const fixtures = Object.fromEntries(
  await Promise.all(
    fixtureNames.map(async (name) => [
      name,
      await readFile(path.join(FIXTURE_DIR, name), "utf8"),
    ]),
  ),
);
if (fixtureNames.length === 0) {
  console.error("No Markdown smoke fixtures found in", FIXTURE_DIR);
  process.exit(2);
}

/** One page. Mirrors the small inline CDP helper used during manual checks. */
class CdpPage {
  constructor(socket) {
    this.socket = socket;
    this.nextId = 0;
    this.pending = new Map();
    socket.addEventListener("message", (event) => {
      const message = JSON.parse(String(event.data));
      if (!message.id) return;
      const request = this.pending.get(message.id);
      if (!request) return;
      this.pending.delete(message.id);
      if (message.error) request.reject(new Error(message.error.message));
      else request.resolve(message.result);
    });
  }

  static async connect(debuggerUrl) {
    const socket = new WebSocket(debuggerUrl);
    await new Promise((resolve, reject) => {
      socket.addEventListener("open", resolve, { once: true });
      socket.addEventListener("error", () => reject(new Error("WebSocket connect failed")), {
        once: true,
      });
    });
    return new CdpPage(socket);
  }

  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++this.nextId;
      this.pending.set(id, { resolve, reject });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression) {
    const response = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true,
    });
    if (response.exceptionDetails) {
      const detail = response.exceptionDetails.exception?.description
        ?? response.exceptionDetails.text
        ?? "Runtime.evaluate threw";
      throw new Error(detail);
    }
    return response.result?.value;
  }

  close() {
    this.socket.close();
  }
}

async function openTarget() {
  const deadline = Date.now() + 15000;
  let lastError = "";
  do {
    try {
      const targets = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json());
      for (const target of targets) {
        if (target.type !== "page" || target.url.startsWith("devtools://")) continue;
        let page;
        try {
          page = await CdpPage.connect(target.webSocketDebuggerUrl);
          const isWorkspace = await page.evaluate(
            "typeof app !== 'undefined' && !!app.workspace && !!app.vault",
          );
          if (isWorkspace) {
            // Obsidian's Reading view renders lazily; with two app windows
            // open, a background one may never render the note we open.
            await page.send("Page.bringToFront");
            return page;
          }
        } catch (error) {
          lastError = String(error);
        }
        page?.close();
      }
    } catch (error) {
      lastError = String(error);
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  } while (Date.now() < deadline);
  throw new Error(
    `Could not find an Obsidian workspace on port ${port}. `
      + "Start Obsidian with --remote-debugging-port and open a vault. "
      + lastError,
  );
}

/**
 * Everything inside this function runs in the Obsidian renderer, where `app`
 * and the DOM are available. It returns an array of passed check names.
 */
async function smokeInPage(fixturesInPage, options) {
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const checks = [];

  function check(name, condition, detail = "") {
    if (!condition) {
      throw new Error(`CHECK FAILED — ${name}${detail ? ` — ${detail}` : ""}`);
    }
    checks.push(name);
  }

  async function waitFor(name, predicate, timeout = 6000) {
    const deadline = performance.now() + timeout;
    while (performance.now() < deadline) {
      try {
        const value = await predicate();
        if (value) return value;
      } catch {
        // The view can still be swapping its DOM; keep polling.
      }
      await sleep(60);
    }
    let hint = "";
    try {
      const active = view();
      hint = ` (file=${active?.file?.path ?? "none"}, mode=${active?.getMode?.() ?? "?"}, `
        + `hidden=${document.hidden}, details=${preview()?.querySelectorAll("details").length ?? 0}, `
        + `source=${!!source()})`;
    } catch {
      // Best-effort diagnostics only; the timeout is still the real failure.
    }
    throw new Error(`Timed out waiting for ${name}${hint}`);
  }

  const plugin = app.plugins.plugins["foldable-content"];
  if (!plugin) {
    throw new Error("The foldable-content community plugin is not enabled in this vault.");
  }

  const originalFile = app.workspace.getActiveFile();
  const folder = options.folder;
  const filePath = (name) => `${folder}/${name}`;
  const view = () => app.workspace.activeLeaf.view;
  const root = () => view().containerEl;
  const source = () => root().querySelector(".markdown-source-view");
  const preview = () => root().querySelector(".markdown-preview-view");

  // The smoke fixtures reuse the same paths on every run. Clear only their
  // remembered session states so assertions about the source-authored
  // initial open/closed values stay deterministic.
  const openStates = plugin.openStates;
  if (openStates instanceof Map) {
    for (const key of [...openStates.keys()]) {
      if (key.startsWith(`${folder}/`)) openStates.delete(key);
    }
  }

  async function openNote(name, mode) {
    const file = app.vault.getAbstractFileByPath(filePath(name));
    if (!file) throw new Error(`Smoke fixture was not created: ${filePath(name)}`);
    await app.workspace.getLeaf(false).openFile(file, {
      state: mode === "preview" ? { mode: "preview" } : { mode: "source", source: false },
    });
    await waitFor(`active file ${name}`, () => view()?.file?.path === filePath(name));
    // The leaf can switch file before its previous DOM is replaced. Waiting
    // for the active path alone would let assertions run against the old note
    // when both fixtures happen to have the same number of folds.
    const heading = fixturesInPage[name].split(/\r?\n/, 1)[0].replace(/^#+\s*/, "");
    await waitFor(`${name} rendered`, () => {
      const rendered = mode === "preview"
        ? preview()?.innerText
        : source()?.querySelector(".cm-content")?.innerText;
      return rendered?.includes(heading) === true;
    });
    await sleep(150);
  }

  const runState = () =>
    [...preview().querySelectorAll("details")].map((d) => d.open);

  try {
    const previous = app.vault.getAbstractFileByPath(folder);
    if (previous) await app.vault.delete(previous, true);
    await app.vault.createFolder(folder);
    for (const [name, content] of Object.entries(fixturesInPage)) {
      await app.vault.create(filePath(name), content);
    }

    // ── 1. Top-level Reading view: prose + code fold + bulk commands ────────
    await openNote("top-level.md", "preview");
    await waitFor("Reading view top-level folds", () => {
      const pv = preview();
      // The reading postprocessor first enhances a transient native fold
      // (`fd-native-prose`) before the source-aware reflow replaces it with
      // the plugin-rendered top-level `details`. Wait for the settled fold:
      // otherwise the later summary click can target a detached element.
      return pv?.querySelectorAll(
        "details.fd-reading-prose:not(.fd-native-prose)",
      ).length === 1
        && pv.querySelectorAll("details.fd-code-fold").length === 1;
    });
    check("Reading view: prose and code folds exist", true);
    check(
      "Reading view: prose collapse is handled by its summary",
      !!preview().querySelector("details.fd-reading-prose > summary")
        && !preview().querySelector(".fd-fold-collapse"),
    );

    app.commands.executeCommandById("foldable-content:collapse-all-folds");
    await waitFor("collapse-all in Reading", () => runState().every((open) => !open));
    check("Reading view: collapse-all closes both folds", true);

    // Query after the settled fold check and bulk command; a lazy reflow can
    // replace the summary element and invalidate an earlier local reference.
    const prose = preview().querySelector("details.fd-reading-prose");
    prose.querySelector(":scope > summary").click();
    await waitFor("prose fold open after summary click", () => {
      return prose.open && prose.querySelector(".fd-prose-content")?.textContent.includes("Body with bold") === true;
    });
    check(
      "Reading view: opening prose fold reveals rendered Markdown",
      prose.querySelector(".fd-prose-content")?.textContent.includes("Body with bold") === true,
    );
    prose.querySelector(":scope > summary").click();
    await waitFor("prose fold closed after summary click", () => !prose.open);
    check("Reading view: summary click collapses the fold", true);

    app.commands.executeCommandById("foldable-content:expand-all-folds");
    await waitFor("expand-all in Reading", () => runState().every((open) => open));
    check("Reading view: expand-all opens both folds", true);

    // ── 2. Top-level Live Preview: both widget types and bulk commands ───────
    await openNote("top-level.md", "source");
    await waitFor("Live Preview mode", () => source()?.classList.contains("is-live-preview"));
    await waitFor("Live Preview top-level widgets", () => {
      const sv = source();
      return sv?.querySelectorAll("details.fd-lp-prose").length === 1
        && sv.querySelectorAll(".fd-lp-fold").length >= 1;
    });
    check("Live Preview: prose and code fold widgets exist", true);

    app.commands.executeCommandById("foldable-content:collapse-all-folds");
    await waitFor(
      "collapse-all in Live Preview",
      () => source().querySelector("details.fd-lp-prose")?.open === false,
    );
    check("Live Preview: collapse-all closes the prose fold", true);

    let lpProse = source().querySelector("details.fd-lp-prose");
    lpProse.querySelector(":scope > summary").click();
    await waitFor("Live Preview prose open", () => source().querySelector("details.fd-lp-prose")?.open === true);
    check(
      "Live Preview: opening prose fold reveals rendered Markdown",
      source().querySelector("details.fd-lp-prose")?.textContent.includes("Body with bold") === true,
    );

    app.commands.executeCommandById("foldable-content:expand-all-folds");
    await waitFor(
      "expand-all in Live Preview",
      () => source().querySelector("details.fd-lp-prose")?.open === true,
    );
    check("Live Preview: expand-all leaves/opens the prose fold", true);

    // Selection-only transactions now reuse the cached scan. Cursor entry into a
    // fold must still reveal source, and leaving it must restore the widget and
    // its expanded state (regression guard for the selection-cache optimization).
    const topEditor = view().editor;
    const lineOf = (token) => topEditor.getValue().split("\n").findIndex((line) => line.includes(token));
    topEditor.setCursor({ line: lineOf("Body with **bold**"), ch: 2 });
    await waitFor("cursor inside prose fold reveals source", () => {
      return !source().querySelector("details.fd-lp-prose")
        && source().innerText.includes("Top-level prose fold");
    });
    check("Live Preview: cursor inside a prose fold reveals editable source", true);
    topEditor.setCursor({ line: lineOf("Before the fold."), ch: 2 });
    await waitFor("cursor outside prose fold restores widget", () => {
      return source().querySelector("details.fd-lp-prose")?.open === true;
    });
    check("Live Preview: leaving a fold restores its still-open widget", true);

    topEditor.setCursor({ line: lineOf("hidden code line one"), ch: 4 });
    await waitFor("cursor inside code fold reveals source", () => {
      return source().querySelectorAll(".fd-lp-fold").length === 0
        && source().innerText.includes("hidden code line two");
    });
    check("Live Preview: cursor inside a code fold reveals editable source", true);
    topEditor.setCursor({ line: lineOf("After the fold."), ch: 2 });
    await waitFor("cursor outside code fold restores widget", () => source().querySelectorAll(".fd-lp-fold").length >= 1);
    check("Live Preview: leaving a code fold restores its widget", true);

    // ── 3. Nested prose folds in both views ──────────────────────────────────
    await openNote("nested.md", "preview");
    await waitFor("nested Reading folds", () => {
      const folds = [...preview().querySelectorAll("details.fd-reading-prose")];
      return folds.length === 2 && folds.some((fold) => fold.querySelector("details.fd-reading-prose"));
    });
    let outer = [...preview().querySelectorAll("details.fd-reading-prose")].find(
      (fold) => fold.querySelector("details.fd-reading-prose"),
    );
    let inner = outer.querySelector("details.fd-prose");
    check("Reading view: nested details are detected as two folds", !!inner);
    check("Reading view: outer starts open and inner starts closed", outer.open === true && inner.open === false);
    inner.querySelector(":scope > summary").click();
    await waitFor("nested inner open in Reading", () => inner.open);
    check(
      "Reading view: inner fold opens with rendered body",
      inner.textContent.includes("Inner body with italic text"),
    );
    check("Reading view: nested folds rely on their summaries for collapse",
      outer.querySelectorAll("details > summary").length === 2
        && outer.querySelectorAll(".fd-fold-collapse").length === 0);

    await openNote("nested.md", "source");
    await waitFor("nested Live Preview fold", () => source()?.querySelectorAll("details.fd-lp-prose").length === 1);
    outer = source().querySelector("details.fd-lp-prose");
    check("Live Preview: outer nested fold is a widget", outer.classList.contains("fd-lp-prose"));
    check(
      "Live Preview: inner details remains toggleable inside the outer body",
      outer.querySelectorAll("details").length === 1
        && outer.querySelector("details").classList.contains("fd-prose"),
    );
    check("Live Preview: nested folds rely on their summaries for collapse",
      outer.querySelectorAll("details > summary").length === 2
        && outer.querySelectorAll(".fd-fold-collapse").length === 0);

    // ── 4. Prose folds inside containers: Reading view ────────────────────────
    await openNote("containers.md", "preview");
    // On older Obsidian builds the native container details can appear one
    // frame before this plugin's post-processor labels them. Wait for the
    // enhanced state itself instead of only the native elements.
    await waitFor("Reading view container folds", () => {
      const folds = [...(preview()?.querySelectorAll("details") ?? [])];
      return folds.length === 4 && folds.every((fold) => fold.classList.contains("fd-native-prose"));
    });
    const containerFolds = [...preview().querySelectorAll("details")];
    check(
      "Reading view: quote, callout, list, and ordered-list folds exist",
      containerFolds.length === 4
        && containerFolds.every((d) => d.classList.contains("fd-native-prose")),
    );
    check(
      "Reading view: container folds keep their summaries without extra controls",
      containerFolds.every((d) => d.querySelector(":scope > summary"))
        && containerFolds.every((d) => d.querySelectorAll(".fd-fold-collapse").length === 0),
    );
    const quoteFold = containerFolds.find((d) =>
      d.querySelector(":scope > summary")?.textContent.includes("Quote fold"),
    );
    quoteFold.querySelector(":scope > summary").click();
    await waitFor("quote container fold open", () => quoteFold.open);
    check(
      "Reading view: quote fold renders bold body and preserves tail",
      quoteFold.textContent.includes("Quote body with bold")
        && preview().textContent.includes("Quote tail."),
    );

    // ── 5. Prose folds inside containers: Live Preview ────────────────────────
    await openNote("containers.md", "source");
    await waitFor(
      "Live Preview container widgets",
      () => source()?.querySelectorAll(".fd-lp-container").length === 3,
    );
    check("Live Preview: blockquote, callout, and list containers are rendered as widgets", true);
    await waitFor(
      "Live Preview container fold details",
      () => source()?.querySelectorAll("details.fd-prose").length === 4,
    );
    check("Live Preview: all four container folds are present", true);

    // ── 6. Blockquoted code folds in both views ───────────────────────────────
    await openNote("blockquote-code.md", "preview");
    await waitFor(
      "Reading view blockquoted code fold",
      () => preview()?.querySelectorAll("details.fd-code-fold").length === 1,
    );
    check("Reading view: blockquoted code fold exists", true);
    let codeFold = preview().querySelector("details.fd-code-fold");
    codeFold.querySelector(":scope > summary").click();
    await waitFor("blockquoted code fold open in Reading", () => codeFold.open);
    check(
      "Reading view: blockquoted code fold reveals hidden line",
      codeFold.textContent.includes("quoted hidden line"),
    );

    await openNote("blockquote-code.md", "source");
    await waitFor(
      "Live Preview blockquoted code container",
      () => source()?.querySelectorAll(".fd-lp-container").length === 1
        && source().querySelectorAll("details.fd-code-fold").length === 1,
    );
    check("Live Preview: blockquoted code fold is rendered inside its blockquote", true);

    // ── 7. Inline prose editing: the summary arrow saves and collapses ────────
    await openNote("inline-edit.md", "preview");
    await waitFor("Reading view inline-edit fold", () => {
      const folds = preview()?.querySelectorAll(
        "details.fd-reading-prose:not(.fd-native-prose)",
      );
      return folds?.length === 1 && folds[0].querySelector(".fd-fold-edit") !== null;
    });
    preview().querySelector("details.fd-reading-prose:not(.fd-native-prose) .fd-fold-edit").click();
    await waitFor(
      "Reading view inline editor opens",
      () => preview()?.querySelector("details.fd-reading-prose.fd-inline-editing") !== null,
    );
    let inlineFold = preview().querySelector("details.fd-inline-editing");
    inlineFold.querySelector(".fd-inline-fold-title").value = "Reading saved title";
    inlineFold.querySelector(".fd-inline-fold-body").value = "Reading saved body";
    inlineFold.querySelector(":scope > summary").click();
    await waitFor("Reading view summary arrow saves and collapses inline edit", () => {
      const next = preview()?.querySelector(
        "details.fd-reading-prose:not(.fd-native-prose)",
      );
      return !preview()?.querySelector(".fd-inline-editing")
        && next?.open === false
        && next.querySelector(":scope > summary")?.textContent.includes("Reading saved title");
    });
    let inlineNote = await app.vault.read(app.vault.getAbstractFileByPath(filePath("inline-edit.md")));
    check(
      "Reading view: summary arrow saves changed title/body and collapses the fold",
      inlineNote.includes("<summary>Reading saved title</summary>")
        && inlineNote.includes("Reading saved body"),
    );

    preview().querySelector("details.fd-reading-prose:not(.fd-native-prose) .fd-fold-edit").click();
    await waitFor(
      "Reading view inline editor reopens for an unchanged save",
      () => preview()?.querySelector("details.fd-reading-prose.fd-inline-editing") !== null,
    );
    const readingUnchangedBefore = await app.vault.read(
      app.vault.getAbstractFileByPath(filePath("inline-edit.md")),
    );
    preview().querySelector("details.fd-reading-prose.fd-inline-editing > summary").click();
    await waitFor(
      "Reading view: arrow saves an unchanged draft and restores the rendered summary",
      () => {
        const next = preview()?.querySelector(
          "details.fd-reading-prose:not(.fd-native-prose)",
        );
        return !preview()?.querySelector(".fd-inline-editing")
          && next?.open === false
          && next.querySelector(":scope > summary")?.textContent.includes("Reading saved title")
          && next.querySelector(".fd-inline-fold-title") === null
          && next.querySelector(".fd-fold-edit") !== null;
      },
    );
    const readingUnchangedAfter = await app.vault.read(
      app.vault.getAbstractFileByPath(filePath("inline-edit.md")),
    );
    check(
      "Reading view: unchanged arrow save restores the summary and leaves the note intact",
      readingUnchangedAfter === readingUnchangedBefore,
    );

    await openNote("inline-edit.md", "source");
    await waitFor("Live Preview inline-edit fold", () => {
      const folds = source()?.querySelectorAll("details.fd-lp-prose");
      return folds?.length === 1 && folds[0].querySelector(".fd-fold-edit") !== null;
    });
    source().querySelector("details.fd-lp-prose .fd-fold-edit").click();
    await waitFor(
      "Live Preview inline editor opens",
      () => source()?.querySelector("details.fd-lp-prose.fd-inline-editing") !== null,
    );
    inlineFold = source().querySelector("details.fd-lp-prose.fd-inline-editing");
    inlineFold.querySelector(".fd-inline-fold-title").value = "Live Preview saved title";
    inlineFold.querySelector(".fd-inline-fold-body").value = "Live Preview saved body";
    inlineFold.querySelector(":scope > summary").click();
    await waitFor("Live Preview summary arrow saves and collapses inline edit", () => {
      const next = source()?.querySelector("details.fd-lp-prose");
      return !source()?.querySelector(".fd-inline-editing")
        && next?.open === false
        && next.querySelector(":scope > summary")?.textContent.includes("Live Preview saved title");
    });
    // Live Preview writes through a CodeMirror dispatch, so the disk write is
    // debounced independently from the DOM update above. Wait for it before
    // reading the note back.
    await waitFor("Live Preview inline edit saved to disk", async () => {
      const note = await app.vault.read(
        app.vault.getAbstractFileByPath(filePath("inline-edit.md")),
      );
      return note.includes("<summary>Live Preview saved title</summary>")
        && note.includes("Live Preview saved body");
    });
    inlineNote = await app.vault.read(app.vault.getAbstractFileByPath(filePath("inline-edit.md")));
    check(
      "Live Preview: summary arrow saves changed title/body and collapses the fold",
      inlineNote.includes("<summary>Live Preview saved title</summary>")
        && inlineNote.includes("Live Preview saved body"),
    );

    source().querySelector("details.fd-lp-prose .fd-fold-edit").click();
    await waitFor(
      "Live Preview inline editor reopens for an unchanged save",
      () => source()?.querySelector("details.fd-lp-prose.fd-inline-editing") !== null,
    );
    const liveUnchangedBefore = app.workspace.activeLeaf.view.editor.getValue();
    source().querySelector("details.fd-lp-prose.fd-inline-editing > summary").click();
    await waitFor(
      "Live Preview: arrow saves an unchanged draft and restores the rendered summary",
      () => {
        const next = source()?.querySelector("details.fd-lp-prose");
        return !source()?.querySelector(".fd-inline-editing")
          && next?.open === false
          && next.querySelector(":scope > summary")?.textContent.includes("Live Preview saved title")
          && next.querySelector(".fd-inline-fold-title") === null
          && next.querySelector(".fd-fold-edit") !== null;
      },
    );
    const liveUnchangedAfter = app.workspace.activeLeaf.view.editor.getValue();
    check(
      "Live Preview: unchanged arrow save restores the summary and leaves the note intact",
      liveUnchangedAfter === liveUnchangedBefore,
    );

    // A quick check that the settings tab is registered and can be activated.
    // Newer Obsidian versions render Settings in a separate window, so inspect
    // the settings API rather than assuming the main window owns the markup.
    const settingsTab = (app.setting.pluginTabs ?? []).find(
      (tab) => tab.id === "foldable-content",
    );
    check("Settings tab is registered", !!settingsTab);
    app.setting.open();
    await sleep(250);
    app.setting.openTabById("foldable-content");
    await sleep(400);
    check(
      "Settings tab opens in Obsidian",
      app.setting.activeTab?.id === "foldable-content",
    );
    app.setting.close();

    return { version: plugin.manifest.version, checks };
  } finally {
    try {
      app.setting?.close?.();
    } catch {
      // best effort
    }
    if (originalFile) {
      try {
        await app.workspace.getLeaf(false).openFile(originalFile);
      } catch {
        // best effort
      }
    }
    try {
      const leftover = app.vault.getAbstractFileByPath(folder);
      if (leftover) await app.vault.delete(leftover, true);
    } catch {
      // best effort
    }
  }
}

const page = await openTarget();
let exitCode = 0;
try {
  const result = await page.evaluate(
    `(${smokeInPage.toString()})(${JSON.stringify(fixtures)}, ${JSON.stringify({ folder: FOLDER })})`,
  );
  console.log(`PASS — Obsidian smoke checks (foldable-content ${result.version})`);
  for (const name of result.checks) console.log(`  ✓ ${name}`);
  console.log(`\n${result.checks.length} checks passed.`);
} catch (error) {
  exitCode = 1;
  console.error("FAIL — Obsidian smoke checks");
  console.error(error instanceof Error ? error.message : String(error));
} finally {
  page.close();
}
process.exit(exitCode);
