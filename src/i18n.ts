import { getLanguage } from "obsidian";
import { DEFAULT_TITLES } from "./core";

export type UiLanguage = "zh" | "en";

export function getUiLanguage(): UiLanguage {
  const language = getLanguage();
  return language.toLowerCase().startsWith("zh") ? "zh" : "en";
}

export function t(zh: string, en: string): string {
  return getUiLanguage() === "zh" ? zh : en;
}

export function defaultTitle(kind: "fold" | "fold-code"): string {
  // A generated fallback title is user-facing text, so follow the UI language.
  // Explicit <summary> titles written in the note are always kept verbatim.
  return t("详情", DEFAULT_TITLES[kind]);
}

export function dynamicText() {
  const zh = getUiLanguage() === "zh";
  return {
    copyCode: zh ? "复制完整代码" : "Copy full code",
    copyFold: zh ? "复制折叠内容" : "Copy folded content",
    collapseFold: zh ? "折叠" : "Collapse",
    expandFold: zh ? "展开" : "Expand",
    editFold: zh ? "编辑折叠源码" : "Edit fold source",
    copied: zh ? "已复制" : "Copied",
    copyFailed: zh ? "复制失败，请手动选择文本" : "Could not copy — select the text manually",
    placeholder: zh ? "在这里写入要折叠的内容" : "Write the content to fold here",
  };
}

/** Accessible name for the Live Preview fold header. */
export function foldActionLabel(open: boolean, title: string): string {
  return open
    ? t(`折叠：${title}`, `Collapse ${title}`)
    : t(`展开：${title}`, `Expand ${title}`);
}
