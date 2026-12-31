/**
 * Minimal Obsidian runtime surface used by the unit-testable helper modules.
 * The real Obsidian package is type-only and has no JavaScript entry point, so
 * Vitest aliases `obsidian` to this file (see vitest.config.mts).
 */
export function getLanguage(): string {
  return "en";
}

export function setIcon(element: HTMLElement, icon: string): void {
  element.setAttribute("data-icon", icon);
}

export class Component {}
export class Notice {
  constructor(..._arguments: unknown[]) {}
}
export const MarkdownRenderer = {
  renderMarkdown: async () => {},
};
export const editorInfoField = {};
export const editorLivePreviewField = {};
export class PluginSettingTab {}
export class Setting {}
export class App {}

export class Scope {
  constructor(_parent?: Scope) {}
  register(): unknown { return {}; }
  unregister(_handler: unknown): void {}
}
