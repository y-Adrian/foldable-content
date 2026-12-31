// @vitest-environment happy-dom
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("obsidian", () => ({
  getLanguage: () => "en",
  setIcon: (element: HTMLElement, icon: string) => {
    element.setAttribute("data-icon", icon);
  },
}));

import {
  addFoldEditControl,
  enhanceNestedProseFolds,
} from "../src/foldDom";

interface ElementOptions {
  cls?: string | string[];
  text?: string;
  attr?: Record<string, string>;
}

/**
 * Happy DOM only provides the DOM primitives. Obsidian adds `createEl` /
 * `createDiv` helpers to the renderer global, so tests supply matching
 * minimal implementations only for the calls made by foldDom.ts.
 */
function createEl(tag: string, options: ElementOptions = {}): HTMLElement {
  const element = document.createElement(tag);
  const classes = Array.isArray(options.cls) ? options.cls : options.cls ? [options.cls] : [];
  if (classes.length > 0) element.classList.add(...classes);
  if (options.text !== undefined) element.textContent = options.text;
  for (const [name, value] of Object.entries(options.attr ?? {})) {
    element.setAttribute(name, value);
  }
  return element;
}

function createDiv(options: ElementOptions = {}): HTMLDivElement {
  return createEl("div", options) as HTMLDivElement;
}

beforeAll(() => {
  Object.assign(globalThis, { createEl, createDiv });
  Object.assign(HTMLElement.prototype, {
    createSpan(this: HTMLElement, options: ElementOptions = {}) {
      return this.appendChild(createEl("span", options));
    },
  });
});

describe("enhanceNestedProseFolds", () => {
  it("adds fold classes, wraps body nodes, and handles nested details in order", () => {
    document.body.innerHTML = `
      <div id="root">
        <details open>
          <summary>Outer fold</summary>
          Intro before.
          <details>
            <summary>Inner fold</summary>
            <p>Inner body.</p>
          </details>
          Outer tail.
        </details>
        <p id="outside">Outside paragraph.</p>
      </div>
    `;
    const root = document.getElementById("root");
    if (!root) throw new Error("Missing root");
    const before = root.textContent;

    enhanceNestedProseFolds(root);

    const outer = root.querySelector<HTMLDetailsElement>(":scope > details");
    if (!outer) throw new Error("Missing outer details");
    expect(outer.classList.contains("fd-prose")).toBe(true);
    expect(outer.classList.contains("fd-reading-prose")).toBe(true);
    expect(outer.classList.contains("fd-native-prose")).toBe(true);
    expect(outer.dataset.fdExplicit).toBe("true");
    // Collapse belongs to the summary disclosure itself, not another button.
    expect(outer.querySelectorAll(":scope > summary.fd-prose-summary .fd-fold-collapse")).toHaveLength(0);

    const content = outer.querySelector<HTMLElement>(":scope > .fd-prose-content");
    if (!content) throw new Error("Missing content wrapper");
    expect(content.classList.contains("markdown-rendered")).toBe(true);
    expect(content.textContent).toContain("Intro before.");
    expect(content.textContent).toContain("Outer tail.");
    expect(content.querySelector("details")).not.toBeNull();
    expect(root.textContent?.replace(/\s+/g, " ").trim()).toBe(
      before?.replace(/\s+/g, " ").trim(),
    );

    const inner = content.querySelector<HTMLDetailsElement>("details");
    if (!inner) throw new Error("Missing inner details");
    expect(inner.classList.contains("fd-prose")).toBe(true);
    expect(inner.querySelector(":scope > .fd-fold-collapse")).toBeNull();
    expect(inner.querySelectorAll(":scope > summary .fd-fold-collapse")).toHaveLength(0);
    expect(inner.querySelector(":scope > .fd-prose-content")?.textContent).toContain(
      "Inner body.",
    );
    expect(outer.querySelectorAll(".fd-fold-collapse")).toHaveLength(0);

    // A late render or a second postprocessor call must be a no-op.
    const wrapperCount = root.querySelectorAll(".fd-prose-content").length;
    const buttonCount = root.querySelectorAll(".fd-fold-collapse").length;
    enhanceNestedProseFolds(root);
    expect(root.querySelectorAll(".fd-prose-content")).toHaveLength(wrapperCount);
    expect(root.querySelectorAll(".fd-fold-collapse")).toHaveLength(buttonCount);
  });

  it("leaves a details element without a summary untouched", () => {
    document.body.innerHTML = `
      <div id="root"><details><p>No summary</p></details></div>
    `;
    const root = document.getElementById("root");
    if (!root) throw new Error("Missing root");

    enhanceNestedProseFolds(root);

    const details = root.querySelector("details");
    if (!details) throw new Error("Missing details");
    expect(details.className).toBe("");
    expect(details.querySelector(".fd-fold-collapse")).toBeNull();
  });

  it("does not rewrap an existing content wrapper or touch plugin-owned folds", () => {
    document.body.innerHTML = `
      <div id="root">
        <details class="fd-prose fd-code-fold">
          <summary>Plugin-owned</summary>
          <p>Already handled</p>
        </details>
        <details>
          <summary>Native-looking</summary>
          <div class="fd-prose-content custom">Existing body</div>
          <p>Loose tail</p>
        </details>
      </div>
    `;
    const root = document.getElementById("root");
    if (!root) throw new Error("Missing root");

    enhanceNestedProseFolds(root);

    const owned = root.querySelectorAll<HTMLDetailsElement>(".fd-code-fold");
    expect(owned).toHaveLength(1);
    expect(owned[0]?.querySelector(".fd-fold-collapse")).toBeNull();

    const [native] = root.querySelectorAll<HTMLDetailsElement>(
      "details:not(.fd-code-fold)",
    );
    if (!native) throw new Error("Missing native details");
    expect(native.querySelectorAll(":scope > .fd-prose-content")).toHaveLength(1);
    expect(native.querySelector(":scope > .fd-prose-content")?.className).toBe(
      "fd-prose-content custom",
    );
    expect(native.querySelector(":scope > .fd-prose-content")?.textContent).toBe(
      "Existing body",
    );
    expect(native.textContent).toContain("Loose tail");
  });

  it("leaves unrelated content and duplicate called details intact", () => {
    document.body.innerHTML = `
      <div id="root"><p>Hello</p><details><summary>One</summary>Body</details></div>
    `;
    const root = document.getElementById("root");
    if (!root) throw new Error("Missing root");
    const p = root.querySelector("p");

    enhanceNestedProseFolds(root);
    enhanceNestedProseFolds(root);

    expect(p?.textContent).toBe("Hello");
    expect(root.querySelectorAll(".fd-prose-content")).toHaveLength(1);
    expect(root.querySelectorAll(":scope > details .fd-fold-collapse")).toHaveLength(0);
  });
});

describe("addFoldEditControl", () => {
  it("adds one labeled pencil button directly after the fold title", () => {
    document.body.innerHTML =
      "<details><summary>Full output</summary><p>Body</p></details>";
    const details = document.querySelector("details");
    if (!details) throw new Error("Missing details");

    addFoldEditControl(details, "Full output", vi.fn());
    addFoldEditControl(details, "Full output", vi.fn());

    const summary = details.querySelector(":scope > summary");
    if (!summary) throw new Error("Missing summary");
    const edit = summary.querySelector<HTMLButtonElement>(":scope > .fd-fold-edit");
    if (!edit) throw new Error("Missing edit button");
    expect(summary.lastElementChild).toBe(edit);
    expect(summary.querySelectorAll(".fd-fold-edit")).toHaveLength(1);
    expect(summary.querySelector(".fd-fold-collapse")).toBeNull();
    expect(edit.getAttribute("aria-label")).toBe("Edit Full output");
    expect(edit.querySelector(".fd-fold-edit-label")?.textContent).toBe("Edit");
  });

  it("calls the edit callback without relying on an extra collapse button", () => {
    document.body.innerHTML =
      "<details><summary>Full output</summary><p>Body</p></details>";
    const details = document.querySelector("details");
    if (!details) throw new Error("Missing details");
    const onEdit = vi.fn();

    addFoldEditControl(details, "Full output", onEdit);
    details.querySelector<HTMLButtonElement>(".fd-fold-edit")?.click();

    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(details.open).toBe(false);
  });

  it("does nothing when a details element has no direct summary", () => {
    document.body.innerHTML = "<details><div>No summary here</div></details>";
    const details = document.querySelector("details");
    if (!details) throw new Error("Missing details");

    addFoldEditControl(details, "Title", vi.fn());

    expect(details.querySelector(".fd-fold-edit")).toBeNull();
  });
});
