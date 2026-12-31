import {
  buildFoldEditorMarkdown,
  type FoldEditorTarget,
} from "./foldEditor";
import { Scope, type App } from "obsidian";
import { dynamicText, t } from "./i18n";

interface KeymapInternals {
  rootScope?: Scope;
  pushScope(scope: Scope): void;
  popScope(scope: Scope): void;
}

export interface InlineProseEditorOptions {
  target: FoldEditorTarget;
  /** Used for a temporary Obsidian keymap scope while editing. */
  app: App;
  /**
   * Persist the draft. `collapse` is true when the user saves through the
   * summary disclosure arrow and expects the saved fold to close immediately.
   */
  onSave: (
    markdown: string,
    target: FoldEditorTarget,
    collapse?: boolean,
  ) => void;
}

/**
 * Turn a rendered prose fold into an editor in place. The real Obsidian
 * rendered nodes are detached while editing and put back on Cancel; nothing is
 * shown in a separate window.
 *
 * This module deliberately knows nothing about Codemirror or the vault. The
 * caller supplies a target and decides how the finished Markdown is written.
 */
export function beginInlineProseEdit(
  details: HTMLDetailsElement,
  options: InlineProseEditorOptions,
): void {
  if (details.classList.contains("fd-inline-editing")) return;

  const summary = details.querySelector<HTMLElement>(":scope > summary");
  const content = details.querySelector<HTMLElement>(
    ":scope > .fd-prose-content",
  );
  if (!summary || !content) return;
  const summaryEl: HTMLElement = summary;
  const contentEl: HTMLElement = content;

  const target = options.target;
  if (target.mode !== "edit-prose") return;

  const summaryNodes = Array.from(summary.childNodes);
  const contentNodes = Array.from(content.childNodes);
  const wasOpen = details.open;
  const originalSummaryLabel = summary.getAttribute("aria-label");
  let done = false;

  // Raw DOM keydown listeners miss Mod+Enter because Obsidian's keymap handles
  // key combinations in the capture phase first. Push a real scope instead, so
  // these keys resolve before the app's regular editing shortcuts.
  const keymap = options.app.keymap as unknown as KeymapInternals;
  const scope = new Scope(keymap.rootScope);
  const saveHandler = scope.register(["Mod"], "Enter", () => {
    finish(false);
    return false;
  });
  const cancelHandler = scope.register([], "Escape", () => {
    finish(true);
    return false;
  });
  keymap.pushScope(scope);

  details.classList.add("fd-inline-editing");
  details.open = true;

  const titleInput = createEl("input", {
    cls: "fd-inline-fold-title",
    attr: {
      type: "text",
      "aria-label": t("折叠标题", "Fold title"),
      placeholder: target.fallbackTitle,
      spellcheck: "false",
    },
  });
  titleInput.value = target.title;
  summary.replaceChildren(titleInput);

  const editor = createDiv({ cls: "fd-inline-fold-editor" });
  const bodyLabel = editor.createEl("label", {
    cls: "fd-inline-fold-body-label",
    text:
      target.kind === "code"
        ? t("内容（代码）", "Content (code)")
        : t("内容（Markdown）", "Content (Markdown)"),
  });
  const bodyInput = bodyLabel.createEl("textarea", {
    cls: "fd-inline-fold-body",
    attr: {
      rows: "8",
      placeholder: dynamicText().placeholder,
      spellcheck: "false",
    },
  });
  bodyInput.value = target.body;

  const actions = editor.createDiv({ cls: "fd-inline-fold-actions" });
  actions.createSpan({
    cls: "fd-inline-fold-hint",
    text: t("⌘/Ctrl + Enter 保存 · Esc 取消", "⌘/Ctrl + Enter to save · Esc to cancel"),
  });
  const cancel = actions.createEl("button", {
    cls: "fd-inline-fold-cancel",
    text: t("取消", "Cancel"),
    attr: { type: "button" },
  });
  const save = actions.createEl("button", {
    cls: "mod-cta fd-inline-fold-save",
    text: t("保存", "Save"),
    attr: { type: "button" },
  });
  content.replaceChildren(editor);

  // While editing, the summary still exposes its left disclosure arrow. A
  // click there saves the draft and collapses the fold; clicks inside the
  // title field must stay in the field instead of toggling the details.
  const handleSummaryClick = (event: MouseEvent) => {
    if (!details.classList.contains("fd-inline-editing")) return;
    event.preventDefault();
    if (event.target === summaryEl) finish(false, true);
  };
  summary.addEventListener("click", handleSummaryClick);

  function finish(restore: boolean, collapse = false): void {
    if (done) return;
    done = true;
    keymap.popScope(scope);
    scope.unregister(saveHandler);
    scope.unregister(cancelHandler);
    details.classList.remove("fd-inline-editing");
    summaryEl.removeEventListener("click", handleSummaryClick);
    if (originalSummaryLabel === null) summaryEl.removeAttribute("aria-label");
    else summaryEl.setAttribute("aria-label", originalSummaryLabel);

    if (restore) {
      summaryEl.replaceChildren(...summaryNodes);
      contentEl.replaceChildren(...contentNodes);
      details.open = wasOpen;
      return;
    }

    const markdown = buildFoldEditorMarkdown(target, {
      title: titleInput.value,
      body: bodyInput.value,
      open: target.open,
    });
    // Saving an unchanged draft does not create a CodeMirror document change,
    // so the caller has nothing to rebuild the widget from. Put the original
    // rendered nodes back on every save path; otherwise a fresh fold saved
    // with the disclosure arrow keeps the title input inside its summary.
    summaryEl.replaceChildren(...summaryNodes);
    contentEl.replaceChildren(...contentNodes);
    // Close synchronously so the fold does not flicker open while the caller
    // persists the Markdown and rebuilds its view widget.
    if (collapse) details.open = false;
    options.onSave(markdown, target, collapse);
  }

  cancel.addEventListener("click", () => finish(true));
  save.addEventListener("click", () => finish(false));

  editor.addEventListener("keydown", (event) => {
    if (
      event.key === "Enter" &&
      event.target === titleInput &&
      !event.shiftKey &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.altKey
    ) {
      event.preventDefault();
      bodyInput.focus();
    }
  });

  // Focusing an input inside <summary> also selects text nicely in most
  // browsers; re-select explicitly so the old title is easy to replace.
  window.setTimeout(() => {
    if (!done && titleInput.isConnected) {
      titleInput.focus();
      titleInput.select();
    }
  }, 0);
}
