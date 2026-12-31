import { Component, MarkdownRenderer, Modal } from "obsidian";
import {
  buildFoldEditorMarkdown,
  type FoldEditorTarget,
} from "./foldEditor";
import { defaultTitle, dynamicText, t } from "./i18n";

export interface VisualFoldEditorOptions {
  target: FoldEditorTarget;
  sourcePath: string;
  onSave: (markdown: string) => void;
}

/**
 * A small form that turns a draft into the plugin's normal `<details>` fold.
 * The preview is a real collapsible element, and its body is rendered through
 * Obsidian's Markdown renderer so headings, lists, links, and math can be
 * checked before the fold is written to the note.
 */
export class VisualFoldEditorModal extends Modal {
  private readonly target: FoldEditorTarget;
  private readonly sourcePath: string;
  private readonly onSave: (markdown: string) => void;
  private readonly renderer = new Component();
  private titleInput!: HTMLInputElement;
  private bodyInput!: HTMLTextAreaElement;
  private openInput!: HTMLInputElement;
  private preview!: HTMLDetailsElement;
  private previewSummary!: HTMLElement;
  private previewBody!: HTMLElement;
  private previewTimer: number | null = null;
  private previewRequest = 0;
  private saving = false;

  constructor(app: ConstructorParameters<typeof Modal>[0], options: VisualFoldEditorOptions) {
    super(app);
    this.target = options.target;
    this.sourcePath = options.sourcePath;
    this.onSave = options.onSave;
    this.shouldRestoreSelection = false;
  }

  override onOpen(): void {
    this.modalEl.addClass("fd-visual-editor-modal");
    this.titleEl.setText(t("可视化折叠编辑器", "Visual fold editor"));
    this.renderer.load();
    this.renderForm();
    this.schedulePreview();
    window.setTimeout(() => {
      this.titleInput.focus();
      this.titleInput.select();
    }, 0);
  }

  override onClose(): void {
    if (this.previewTimer !== null) {
      window.clearTimeout(this.previewTimer);
      this.previewTimer = null;
    }
    this.previewRequest += 1;
    this.renderer.unload();
    this.contentEl.empty();
    this.modalEl.removeClass("fd-visual-editor-modal");
  }

  private renderForm(): void {
    const root = this.contentEl.createDiv({ cls: "fd-visual-editor" });
    root.createEl("p", {
      cls: "fd-visual-editor-hint",
      text:
        this.target.mode === "insert"
          ? t(
              "填写要折叠的标题和内容。保存后会按当前位置插入，不需要手写 HTML 标签。",
              "Fill in the fold's title and content. Saving writes the fold at the current position — no HTML tags required.",
            )
          : t(
              "修改这个折叠的标题和内容；保存后会原位更新。",
              "Change this fold's title and content. Saving updates it in place.",
            ),
    });

    const titleField = root.createEl("label", { cls: "fd-visual-editor-field" });
    titleField.createSpan({
      cls: "fd-visual-editor-label",
      text: t("标题", "Title"),
    });
    this.titleInput = titleField.createEl("input", {
      cls: "fd-visual-editor-title",
      attr: {
        type: "text",
        placeholder: defaultTitle(this.target.kind === "code" ? "fold-code" : "fold"),
        spellcheck: "false",
      },
    });
    this.titleInput.value = this.target.title;
    this.titleInput.addEventListener("input", () => this.schedulePreview());
    this.titleInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.metaKey && !event.ctrlKey) {
        event.preventDefault();
        this.bodyInput.focus();
      }
    });

    const bodyField = root.createEl("label", { cls: "fd-visual-editor-field" });
    bodyField.createSpan({
      cls: "fd-visual-editor-label",
      text:
        this.target.kind === "code"
          ? t("内容（代码）", "Content (code)")
          : t("内容（Markdown）", "Content (Markdown)"),
    });
    this.bodyInput = bodyField.createEl("textarea", {
      cls: "fd-visual-editor-body",
      attr: {
        rows: "10",
        placeholder: dynamicText().placeholder,
        spellcheck: "false",
      },
    });
    this.bodyInput.value = this.target.body;
    this.bodyInput.addEventListener("input", () => this.schedulePreview());

    const openField = root.createEl("label", {
      cls: "fd-visual-editor-check-row",
    });
    this.openInput = openField.createEl("input", { type: "checkbox" });
    this.openInput.checked = this.target.open;
    openField.createSpan({
      text: t("初始展开（写入 open 属性）", "Start expanded (writes the open attribute)"),
    });
    this.openInput.addEventListener("change", () => {
      this.preview.open = this.openInput.checked;
      this.schedulePreview();
    });
    root.createEl("p", {
      cls: "fd-visual-editor-note",
      text: t(
        "未勾选时，未写 open 属性的折叠仍遵循设置中的默认展开选项。",
        "When unchecked, a fold without an open attribute follows the “Expand folds by default” setting.",
      ),
    });

    const previewWrap = root.createDiv({ cls: "fd-visual-editor-preview-wrap" });
    previewWrap.createSpan({
      cls: "fd-visual-editor-preview-label",
      text: t("预览", "Preview"),
    });
    this.preview = previewWrap.createEl("details", {
      cls: "fd-visual-editor-preview",
    });
    this.preview.open = this.openInput.checked;
    this.previewSummary = this.preview.createEl("summary", {
      cls: "fd-visual-editor-preview-summary",
    });
    this.previewBody = this.preview.createDiv({
      cls: "fd-visual-editor-preview-body markdown-rendered",
    });
    // Clicking the native preview summary is just a local view toggle. It
    // should not change the checkbox the user explicitly set above.
    this.previewSummary.addEventListener("click", (event) => {
      event.stopPropagation();
    });

    const actions = root.createDiv({ cls: "fd-visual-editor-actions" });
    actions.createSpan({
      cls: "fd-visual-editor-shortcut",
      text: t("⌘/Ctrl + Enter 保存", "⌘/Ctrl + Enter to save"),
    });
    const cancel = actions.createEl("button", {
      cls: "fd-visual-editor-cancel",
      text: t("取消", "Cancel"),
      attr: { type: "button" },
    });
    cancel.addEventListener("click", () => this.close());
    const save = actions.createEl("button", {
      cls: "mod-cta fd-visual-editor-save",
      text:
        this.target.mode === "insert"
          ? t("插入折叠", "Insert fold")
          : t("保存修改", "Save changes"),
      attr: { type: "button" },
    });
    save.addEventListener("click", () => this.submit());

    root.addEventListener("keydown", (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
        event.preventDefault();
        this.submit();
      }
    });
  }

  private schedulePreview(): void {
    if (this.previewTimer !== null) window.clearTimeout(this.previewTimer);
    this.previewTimer = window.setTimeout(() => {
      this.previewTimer = null;
      void this.renderPreview();
    }, 140);
  }

  private async renderPreview(): Promise<void> {
    const request = ++this.previewRequest;
    const title =
      this.titleInput.value.trim() ||
      this.target.fallbackTitle ||
      defaultTitle("fold");
    this.previewSummary.setText(title);
    this.preview.open = this.openInput.checked;
    const body = this.bodyInput.value;
    const staging = document.createElement("div");
    if (body.trim().length === 0) {
      staging.createEl("p", {
        cls: "fd-visual-editor-empty",
        text: t("还没有内容。", "No content yet."),
      });
    } else if (this.target.kind === "code") {
      staging.createEl("pre", { text: body });
    } else {
      await MarkdownRenderer.render(
        this.app,
        body,
        staging,
        this.sourcePath,
        this.renderer,
      );
    }
    if (request !== this.previewRequest) return;
    this.previewBody.replaceChildren(...Array.from(staging.childNodes));
  }

  private submit(): void {
    if (this.saving) return;
    this.saving = true;
    const markdown = buildFoldEditorMarkdown(this.target, {
      title: this.titleInput.value,
      body: this.bodyInput.value,
      open: this.openInput.checked,
    });
    this.close();
    this.onSave(markdown);
  }
}
