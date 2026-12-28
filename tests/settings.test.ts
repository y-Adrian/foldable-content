import { describe, expect, it, vi } from "vitest";

vi.mock("obsidian", () => ({
  App: class {},
  PluginSettingTab: class {},
  Setting: class {},
  getLanguage: () => "en",
}));

import {
  DEFAULT_SETTINGS,
  readStoredFoldStates,
  readStoredSettings,
} from "../src/settings";

describe("readStoredSettings", () => {
  it("accepts every known boolean setting and ignores unknown keys", () => {
    const stored = {
      defaultOpen: true,
      rememberState: false,
      persistState: true,
      showLineCount: false,
      showCopyButton: false,
      autoComplete: false,
      suggestFoldOnPaste: false,
      futureSetting: true,
      foldStates: { "note.md|0|prose": true },
    };

    expect(readStoredSettings(stored)).toEqual({
      defaultOpen: true,
      rememberState: false,
      persistState: true,
      showLineCount: false,
      showCopyButton: false,
      autoComplete: false,
      suggestFoldOnPaste: false,
    });
    expect(Object.keys(readStoredSettings(stored))).not.toContain("futureSetting");
  });

  it("ignores non-boolean and missing values instead of coercing them", () => {
    expect(
      readStoredSettings({
        defaultOpen: "true",
        rememberState: 1,
        persistState: null,
        showLineCount: undefined,
        showCopyButton: {},
        autoComplete: "false",
        suggestFoldOnPaste: [],
      }),
    ).toEqual({});
  });

  it("returns an empty object for missing or non-object plugin data", () => {
    for (const value of [undefined, null, true, "settings", 3, []]) {
      expect(readStoredSettings(value)).toEqual({});
    }
  });

  it("merges safely over defaults without changing the defaults object", () => {
    const snapshot = { ...DEFAULT_SETTINGS };
    const loaded = {
      ...DEFAULT_SETTINGS,
      ...readStoredSettings({ persistState: true, showLineCount: false }),
    };

    expect(snapshot).toEqual(DEFAULT_SETTINGS);
    expect(loaded.persistState).toBe(true);
    expect(loaded.showLineCount).toBe(false);
    expect(loaded.rememberState).toBe(DEFAULT_SETTINGS.rememberState);
  });
});

describe("readStoredFoldStates", () => {
  it("keeps only boolean fold-state entries", () => {
    expect(
      readStoredFoldStates({
        foldStates: {
          "a.md|0|prose": true,
          "a.md|3|fold-1": false,
          "bad-null": null,
          "bad-string": "true",
          "bad-number": 1,
        },
      }),
    ).toEqual({
      "a.md|0|prose": true,
      "a.md|3|fold-1": false,
    });
  });

  it("handles missing, malformed, and inherited fold-state storage", () => {
    expect(readStoredFoldStates(undefined)).toEqual({});
    expect(readStoredFoldStates(null)).toEqual({});
    expect(readStoredFoldStates({})).toEqual({});
    expect(readStoredFoldStates({ foldStates: null })).toEqual({});
    expect(readStoredFoldStates({ foldStates: "invalid" })).toEqual({});
    expect(readStoredFoldStates({ foldStates: true })).toEqual({});

    const inherited = Object.create({ foldStates: { inherited: true } }) as object;
    expect(readStoredFoldStates(inherited)).toEqual({});
  });
});
