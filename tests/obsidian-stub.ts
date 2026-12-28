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

export class PluginSettingTab {}
export class Setting {}
export class App {}
