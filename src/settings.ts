import { App, PluginSettingTab, Setting, type SettingDefinitionItem } from "obsidian";
import { t } from "./i18n";
import type FoldableDetailsPlugin from "./main";

const BUG_REPORT_URL =
  "https://github.com/y-Adrian/foldable-content/issues/new?template=bug_report.yml";
const FEATURE_REQUEST_URL =
  "https://github.com/y-Adrian/foldable-content/issues/new?template=feature_request.yml";
const ISSUES_URL = "https://github.com/y-Adrian/foldable-content/issues";

export interface FoldableDetailsSettings {
  /** Initial state for prose and code folds without an `open` attribute. */
  defaultOpen: boolean;
  /** Keep code-fold toggles for the app session so re-renders do not reset them. */
  rememberState: boolean;
  /** Write remembered fold states to plugin data so they survive a restart. */
  persistState: boolean;
  showLineCount: boolean;
  showCopyButton: boolean;
  /** Complete a standalone `<details>` opener into an empty fold skeleton. */
  autoComplete: boolean;
  /** Offer to fold long text after a normal paste in the Markdown editor. */
  suggestFoldOnPaste: boolean;
}

export const DEFAULT_SETTINGS: FoldableDetailsSettings = {
  defaultOpen: false,
  rememberState: true,
  persistState: false,
  showLineCount: true,
  showCopyButton: true,
  autoComplete: true,
  suggestFoldOnPaste: true,
};

/**
 * Keep only well-formed boolean settings from plugin data. Unknown keys and
 * values changed by hand (or by an older/newer plugin version) are ignored so
 * a malformed `data.json` can never disable a feature by accident.
 */
export function readStoredSettings(value: unknown): Partial<FoldableDetailsSettings> {
  if (typeof value !== "object" || value === null) return {};
  const record = value as Record<string, unknown>;
  const loaded: Partial<FoldableDetailsSettings> = {};
  if (typeof record.defaultOpen === "boolean") loaded.defaultOpen = record.defaultOpen;
  if (typeof record.rememberState === "boolean") loaded.rememberState = record.rememberState;
  if (typeof record.persistState === "boolean") loaded.persistState = record.persistState;
  if (typeof record.showLineCount === "boolean") loaded.showLineCount = record.showLineCount;
  if (typeof record.showCopyButton === "boolean") loaded.showCopyButton = record.showCopyButton;
  if (typeof record.autoComplete === "boolean") loaded.autoComplete = record.autoComplete;
  if (typeof record.suggestFoldOnPaste === "boolean") {
    loaded.suggestFoldOnPaste = record.suggestFoldOnPaste;
  }
  return loaded;
}

/**
 * Extract persisted fold-open choices. Only boolean entries are trusted;
 * anything else is a corrupt or foreign value and is skipped.
 */
export function readStoredFoldStates(value: unknown): Record<string, boolean> {
  if (typeof value !== "object" || value === null) return {};
  if (!Object.prototype.hasOwnProperty.call(value, "foldStates")) return {};
  const foldStates = (value as Record<string, unknown>).foldStates;
  if (typeof foldStates !== "object" || foldStates === null) return {};
  const states: Record<string, boolean> = {};
  for (const [key, open] of Object.entries(foldStates)) {
    if (typeof open === "boolean") states[key] = open;
  }
  return states;
}

export class FoldableDetailsSettingTab extends PluginSettingTab {
  constructor(
    app: App,
    private readonly plugin: FoldableDetailsPlugin,
  ) {
    super(app, plugin);
  }

  override getSettingDefinitions(): SettingDefinitionItem[] {
    return [
      {
        type: "group",
        heading: t("Foldable Content 设置", "Foldable Content settings"),
        items: [
          {
            name: t("默认展开折叠内容", "Expand folds by default"),
            desc: t(
              "控制正文与代码块内没有 open 属性的 <details>，也决定“将选中内容包进折叠块”命令插入的折叠块是否带 open 属性。显式写在源码里的 <details open> 始终优先。",
              "Controls prose and code-block folds without an open attribute, and whether the wrap-selection command inserts <details open>. An explicit open attribute in the note always wins.",
            ),
            control: { type: "toggle", key: "defaultOpen", defaultValue: false },
          },
          {
            name: t(
              "在本次会话中记住折叠状态",
              "Remember fold state for this session",
            ),
            desc: t(
              "记住你手动展开或折叠的选择，视图重绘时不会丢失；单独开启下一项后才会跨重启保存。",
              "Keeps your manual open/closed choices when a view re-renders. Turn on the next option to also keep them across restarts.",
            ),
            control: { type: "toggle", key: "rememberState", defaultValue: true },
          },
          {
            name: t(
              "重启后恢复折叠状态",
              "Restore fold state after restart",
            ),
            desc: t(
              "需要开启上一项。把当前会话记录的折叠选择保存到插件数据，重启 Obsidian 后恢复；关闭后不写入保存数据。",
              "Requires the previous option. Saves the fold choices from this session in plugin data and restores them after Obsidian restarts. When off, nothing is written to disk.",
            ),
            control: { type: "toggle", key: "persistState", defaultValue: false },
          },
          {
            name: t("显示语言与行数", "Show language and line count"),
            desc: t(
              "在代码块内折叠栏的标题旁显示代码语言和隐藏的行数。",
              "Shows the code language and hidden line count beside a code-fold title.",
            ),
            control: { type: "toggle", key: "showLineCount", defaultValue: true },
          },
          {
            name: t("显示复制代码按钮", "Show code copy button"),
            desc: t(
              "阅读视图的代码块按钮复制完整代码（包括隐藏部分）；Live Preview 折叠状态的折叠栏按钮只复制被折叠的行，展开后隐藏。",
              "In Reading view, the code-block button copies the full code, including folded lines. In Live Preview, the collapsed fold header copies only its folded lines and hides when expanded.",
            ),
            control: { type: "toggle", key: "showCopyButton", defaultValue: true },
          },
          {
            name: t("自动补全折叠框架", "Auto-complete the fold skeleton"),
            desc: t(
              "在 Markdown 编辑器（源码模式或 Live Preview）中，当一行只输入了 <details> 或 <details open> 时，自动补齐 <summary></summary>、正文空行和 </details>，并把光标放进 <summary> 中。本开关只控制自动触发；关闭后仍可用 ⌘H / Ctrl+H 的“新建可编辑折叠”命令。",
              "In the Markdown editor (Source mode or Live Preview), completing a line that consists only of <details> or <details open> inserts <summary></summary>, an empty body line, and </details>, with the cursor inside the summary. This setting only controls automatic completion; the New editable fold command (⌘H on macOS, Ctrl+H on Windows/Linux) remains available when it is off.",
            ),
            control: { type: "toggle", key: "autoComplete", defaultValue: true },
          },
          {
            name: t(
              "粘贴长内容后提示折叠",
              "Suggest a fold after pasting long content",
            ),
            desc: t(
              "在编辑器中粘贴至少 8 行或 500 个字符的文本后，显示可点击的“折叠这段”提示；不会自动更改内容。也可从命令面板执行“将剪贴板内容粘贴为折叠块”。",
              "After pasting text with at least 8 lines or 500 characters in the editor, shows a clickable “Fold this” prompt without changing the text automatically. You can also run the Paste clipboard text as a fold block command.",
            ),
            control: {
              type: "toggle",
              key: "suggestFoldOnPaste",
              defaultValue: true,
            },
          },
          {
            name: t("折叠语法提示", "Fold syntax reminder"),
            render: (setting) => {
              this.renderHint(setting.settingEl.createDiv({ cls: "fd-settings-hint" }));
            },
          },
        ],
      },
      {
        type: "group",
        heading: t("帮助与反馈", "Help and feedback"),
        items: [
          {
            name: t("报告问题", "Report a bug"),
            desc: t(
              "打开 GitHub 的 Bug 报告表单，请附上插件版本、Obsidian 版本、系统、复现步骤，以及能展示问题的最小笔记片段。",
              "Open the GitHub bug report form. Include your plugin version, Obsidian version, operating system, steps to reproduce, and a minimal note snippet.",
            ),
            action: () => window.open(BUG_REPORT_URL, "_blank", "noopener,noreferrer"),
          },
          {
            name: t("建议新功能", "Request a feature"),
            desc: t(
              "有改进想法时，可以通过 GitHub 的功能建议表单告诉我们。",
              "Have an idea for an improvement? Share it with the GitHub feature request form.",
            ),
            action: () => window.open(FEATURE_REQUEST_URL, "_blank", "noopener,noreferrer"),
          },
          {
            name: t("查看已知问题", "View open issues"),
            desc: t(
              "搜索已经报告的问题、修复进度和社区讨论。",
              "Search reported issues, fix progress, and community discussion.",
            ),
            action: () => window.open(ISSUES_URL, "_blank", "noopener,noreferrer"),
          },
        ],
      },
    ];
  }

  override getControlValue(key: string): unknown {
    if (key === "defaultOpen") return this.plugin.settings.defaultOpen;
    if (key === "rememberState") return this.plugin.settings.rememberState;
    if (key === "persistState") return this.plugin.settings.persistState;
    if (key === "showLineCount") return this.plugin.settings.showLineCount;
    if (key === "showCopyButton") return this.plugin.settings.showCopyButton;
    if (key === "autoComplete") return this.plugin.settings.autoComplete;
    if (key === "suggestFoldOnPaste") {
      return this.plugin.settings.suggestFoldOnPaste;
    }
    return undefined;
  }

  override async setControlValue(key: string, value: unknown): Promise<void> {
    if (typeof value !== "boolean") return;
    if (key === "defaultOpen") this.plugin.settings.defaultOpen = value;
    else if (key === "rememberState") this.plugin.settings.rememberState = value;
    else if (key === "persistState") this.plugin.settings.persistState = value;
    else if (key === "showLineCount") this.plugin.settings.showLineCount = value;
    else if (key === "showCopyButton") this.plugin.settings.showCopyButton = value;
    else if (key === "autoComplete") this.plugin.settings.autoComplete = value;
    else if (key === "suggestFoldOnPaste") {
      this.plugin.settings.suggestFoldOnPaste = value;
    }
    else return;
    if (key === "rememberState" && !value) this.plugin.clearRememberedState();
    await this.plugin.saveSettings();
    this.plugin.refreshPreviews();
  }

  override display(): void {
    const { containerEl } = this;
    containerEl.empty();

    new Setting(containerEl)
      .setName(t("Foldable Content 设置", "Foldable Content settings"))
      .setHeading();

    new Setting(containerEl)
      .setName(t("默认展开折叠内容", "Expand folds by default"))
      .setDesc(
        t(
          "控制正文与代码块内没有 open 属性的 <details>，也决定“将选中内容包进折叠块”命令插入的折叠块是否带 open 属性。显式写在源码里的 <details open> 始终优先。",
          "Controls prose and code-block folds without an open attribute, and whether the wrap-selection command inserts <details open>. An explicit open attribute in the note always wins.",
        ),
      )
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.defaultOpen).onChange(async (value) => {
          this.plugin.settings.defaultOpen = value;
          await this.plugin.saveSettings();
          this.plugin.refreshPreviews();
        }),
      );

    new Setting(containerEl)
      .setName(
        t("在本次会话中记住折叠状态", "Remember fold state for this session"),
      )
      .setDesc(
        t(
          "记住你手动展开或折叠的选择，视图重绘时不会丢失；单独开启下一项后才会跨重启保存。",
          "Keeps your manual open/closed choices when a view re-renders. Turn on the next option to also keep them across restarts.",
        ),
      )
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.rememberState).onChange(async (value) => {
          this.plugin.settings.rememberState = value;
          if (!value) this.plugin.clearRememberedState();
          await this.plugin.saveSettings();
          this.plugin.refreshPreviews();
        }),
      );

    new Setting(containerEl)
      .setName(
        t("重启后恢复折叠状态", "Restore fold state after restart"),
      )
      .setDesc(
        t(
          "需要开启上一项。把当前会话记录的折叠选择保存到插件数据，重启 Obsidian 后恢复；关闭后不写入保存数据。",
          "Requires the previous option. Saves the fold choices from this session in plugin data and restores them after Obsidian restarts. When off, nothing is written to disk.",
        ),
      )
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.persistState).onChange(async (value) => {
          this.plugin.settings.persistState = value;
          await this.plugin.saveSettings();
        }),
      );

    new Setting(containerEl)
      .setName(t("显示语言与行数", "Show language and line count"))
      .setDesc(
        t(
          "在代码块内折叠栏的标题旁显示代码语言和隐藏的行数。",
          "Shows the code language and hidden line count beside a code-fold title.",
        ),
      )
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.showLineCount).onChange(async (value) => {
          this.plugin.settings.showLineCount = value;
          await this.plugin.saveSettings();
          this.plugin.refreshPreviews();
        }),
      );

    new Setting(containerEl)
      .setName(t("显示复制代码按钮", "Show code copy button"))
      .setDesc(
        t(
          "阅读视图的代码块按钮复制完整代码（包括隐藏部分）；Live Preview 折叠状态的折叠栏按钮只复制被折叠的行，展开后隐藏。",
          "In Reading view, the code-block button copies the full code, including folded lines. In Live Preview, the collapsed fold header copies only its folded lines and hides when expanded.",
        ),
      )
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.showCopyButton).onChange(async (value) => {
          this.plugin.settings.showCopyButton = value;
          await this.plugin.saveSettings();
          this.plugin.refreshPreviews();
        }),
      );

    new Setting(containerEl)
      .setName(t("自动补全折叠框架", "Auto-complete the fold skeleton"))
      .setDesc(
        t(
          "在 Markdown 编辑器（源码模式或 Live Preview）中，当一行只输入了 <details> 或 <details open> 时，自动补齐 <summary></summary>、正文空行和 </details>，并把光标放进 <summary> 中。本开关只控制自动触发；关闭后仍可用 ⌘H / Ctrl+H 的“新建可编辑折叠”命令。",
          "In the Markdown editor (Source mode or Live Preview), completing a line that consists only of <details> or <details open> inserts <summary></summary>, an empty body line, and </details>, with the cursor inside the summary. This setting only controls automatic completion; the New editable fold command (⌘H on macOS, Ctrl+H on Windows/Linux) remains available when it is off.",
        ),
      )
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.autoComplete).onChange(async (value) => {
          this.plugin.settings.autoComplete = value;
          await this.plugin.saveSettings();
          this.plugin.refreshPreviews();
        }),
      );

    new Setting(containerEl)
      .setName(t("粘贴长内容后提示折叠", "Suggest a fold after pasting long content"))
      .setDesc(
        t(
          "在编辑器中粘贴至少 8 行或 500 个字符的文本后，显示可点击的“折叠这段”提示；不会自动更改内容。也可从命令面板执行“将剪贴板内容粘贴为折叠块”。",
          "After pasting text with at least 8 lines or 500 characters in the editor, shows a clickable “Fold this” prompt without changing the text automatically. You can also run the Paste clipboard text as a fold block command.",
        ),
      )
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.suggestFoldOnPaste)
          .onChange(async (value) => {
            this.plugin.settings.suggestFoldOnPaste = value;
            await this.plugin.saveSettings();
            this.plugin.refreshPreviews();
          }),
      );

    this.renderHint(containerEl.createDiv({ cls: "fd-settings-hint" }));
    this.renderFeedback(containerEl);
  }

  private renderHint(hint: HTMLElement): void {
    hint.createEl("p", {
      text: t(
        "正文与代码块使用同一种折叠标签：单独一行写 <details>，下一行写 <summary>标题</summary>，正文之后单独一行写 </details>。正文折叠不需要 >，也不需要代码围栏；正文照常按 Markdown 渲染。",
        "Prose and code blocks use the same folding tags: write <details> on its own line, <summary>Title</summary> on the next line, and </details> after the body. Prose folds need no > and no code fence; the body is still rendered as Markdown.",
      ),
    });
    const prose = hint.createEl("pre");
    prose.createEl("code", {
      text:
        "<details>\n" +
        `<summary>${t("查看完整输出", "View full output")}</summary>\n\n` +
        `${t(
          "这里写 Markdown，可以放列表、图片或代码块。",
          "Write Markdown here. Lists, images, and code blocks are welcome.",
        )}\n` +
        "</details>",
    });

    hint.createEl("p", {
      text: t(
        "代码块内折叠：在围栏代码块中，只把选中的行放进 <details> 和 </details> 之间；未标记的代码保持可见。",
        "Code-block folds wrap only the selected lines in <details> and </details> inside a fenced code block. Unmarked code stays visible.",
      ),
    });
    const block = hint.createEl("pre");
    block.createEl("code", {
      text:
        "```bash\n" +
        `echo "${t("折叠前可见", "visible before")}"\n` +
        "<details>\n" +
        `<summary>${t("完整日志", "Full log")}</summary>\n` +
        "journalctl -u demo-api --no-pager\n" +
        "</details>\n" +
        `echo "${t("折叠后可见", "visible after")}"\n` +
        "```",
    });
    hint.createEl("p", {
      text: t(
        "写 <details open> 可默认展开。没有 open 属性时使用上方的“默认展开折叠内容”设置。一个代码块内可以有多个折叠区域；折叠区域不能嵌套。",
        "Write <details open> to expand by default. Without the open attribute, the Expand folds by default setting applies. Code may contain several regions; folds cannot be nested.",
      ),
    });
    hint.createEl("p", {
      text: t(
        "默认快捷键：macOS 用 ⌘H 新建可编辑折叠、⇧⌘H 将选中内容包进折叠块、⌥⌘E 编辑光标处的折叠；Windows/Linux 用 Ctrl+H、Ctrl+Shift+H 和 Ctrl+Alt+E。若与系统、Obsidian 或其他插件冲突，请在 设置 → 快捷键 中搜索 Foldable Content 重新绑定。",
        "Default shortcuts on macOS: ⌘H creates a new editable fold, ⇧⌘H wraps the selection in a fold block, and ⌥⌘E edits the fold at the cursor; on Windows/Linux use Ctrl+H, Ctrl+Shift+H, and Ctrl+Alt+E. If a shortcut conflicts with the system, Obsidian, or another plugin, search for Foldable Content in Settings → Hotkeys to reassign it.",
      ),
    });
  }

  private renderFeedback(containerEl: HTMLElement): void {
    new Setting(containerEl)
      .setName(t("帮助与反馈", "Help and feedback"))
      .setHeading();

    new Setting(containerEl)
      .setName(t("报告问题", "Report a bug"))
      .setDesc(
        t(
          "打开 GitHub 的 Bug 报告表单，请附上插件版本、Obsidian 版本、系统、复现步骤，以及能展示问题的最小笔记片段。",
          "Open the GitHub bug report form. Include your plugin version, Obsidian version, operating system, steps to reproduce, and a minimal note snippet.",
        ),
      )
      .addButton((button) =>
        button.setButtonText(t("提交问题", "Report a bug")).onClick(() => {
          window.open(BUG_REPORT_URL, "_blank", "noopener,noreferrer");
        }),
      );

    new Setting(containerEl)
      .setName(t("建议新功能", "Request a feature"))
      .setDesc(
        t(
          "有改进想法时，可以通过 GitHub 的功能建议表单告诉我们。",
          "Have an idea for an improvement? Share it with the GitHub feature request form.",
        ),
      )
      .addButton((button) =>
        button.setButtonText(t("提交建议", "Send a request")).onClick(() => {
          window.open(FEATURE_REQUEST_URL, "_blank", "noopener,noreferrer");
        }),
      );

    new Setting(containerEl)
      .setName(t("查看已知问题", "View open issues"))
      .setDesc(
        t(
          "搜索已经报告的问题、修复进度和社区讨论。",
          "Search reported issues, fix progress, and community discussion.",
        ),
      )
      .addButton((button) =>
        button.setButtonText(t("打开 Issues", "Open issues")).onClick(() => {
          window.open(ISSUES_URL, "_blank", "noopener,noreferrer");
        }),
      );
  }
}
