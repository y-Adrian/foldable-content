import { getLanguage } from "obsidian";
import { DEFAULT_TITLES } from "./core";

export type UiLanguage = "zh" | "en";

export function getUiLanguage(): UiLanguage {
  try {
    // getLanguage() is the documented API. Keep a fallback for older
    // Obsidian versions that predate the export.
    if (typeof getLanguage === "function") {
      const language = getLanguage();
      if (language) return language.toLowerCase().startsWith("zh") ? "zh" : "en";
    }
    const momentLocale = window.moment?.locale?.();
    if (momentLocale) {
      return momentLocale.toLowerCase().startsWith("zh") ? "zh" : "en";
    }
  } catch {
    // Fall through to the document language.
  }
  const lang = document.documentElement.lang || navigator.language || "en";
  return lang.toLowerCase().startsWith("zh") ? "zh" : "en";
}

export function t(zh: string, en: string): string {
  return getUiLanguage() === "zh" ? zh : en;
}

export function defaultTitle(kind: "fold" | "fold-code"): string {
  return DEFAULT_TITLES[kind];
}

export function dynamicText() {
  const zh = getUiLanguage() === "zh";
  return {
    copyCode: zh ? "复制代码" : "Copy code",
    copyFold: zh ? "复制折叠内容" : "Copy folded content",
    copied: zh ? "已复制" : "Copied",
    copyFailed: zh ? "复制失败，请手动选择文本" : "Could not copy — select the text manually",
    placeholder: zh ? "在这里写入要折叠的内容" : "Write the content to fold here",
  };
}
