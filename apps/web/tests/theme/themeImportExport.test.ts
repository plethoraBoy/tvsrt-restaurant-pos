import { act } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import {
  DEFAULT_THEME_BUILDER_CONFIG,
  DEFAULT_THEME_LIBRARY,
  THEME_BUILDER_CONFIG_VERSION,
  THEME_BUILDER_LIBRARY_STORAGE_KEY,
  THEME_BUILDER_STORAGE_KEY,
  THEME_BUNDLE_APP,
  THEME_BUNDLE_VERSION,
  createThemeBundle,
  validateThemeBundle,
  validateThemeLibraryStrict,
  useThemeBuilderStore,
} from "@/store/themeBuilderStore";

beforeEach(() => {
  localStorage.clear();
  act(() => {
    useThemeBuilderStore.setState({
      hydrated: false,
      autoSave: true,
      previewConfig: null,
      previewLibrary: null,
      library: DEFAULT_THEME_LIBRARY,
    });
    useThemeBuilderStore.getState().reset();
  });
});

function snapshot() {
  const state = useThemeBuilderStore.getState();
  return {
    config: JSON.stringify(state.config),
    library: JSON.stringify(state.library),
    previewConfig: state.previewConfig,
    previewLibrary: state.previewLibrary,
    configStorage: localStorage.getItem(THEME_BUILDER_STORAGE_KEY),
    libraryStorage: localStorage.getItem(THEME_BUILDER_LIBRARY_STORAGE_KEY),
  };
}

describe("strict theme bundle import/export", () => {
  it("exports a versioned, self-identifying bundle", () => {
    act(() => {
      useThemeBuilderStore.getState().saveTheme("Bundled theme");
      useThemeBuilderStore.getState().update((current) => ({ ...current, themeName: "Bundled theme" }));
    });

    const parsed = JSON.parse(useThemeBuilderStore.getState().exportConfig()) as {
      bundleVersion: number;
      app: string;
      identity: { themeName: string };
      config: { version: number; themeName: string };
      library: { themes: Array<{ name: string }> };
    };

    expect(parsed.bundleVersion).toBe(THEME_BUNDLE_VERSION);
    expect(parsed.app).toBe(THEME_BUNDLE_APP);
    expect(parsed.identity.themeName).toBe("Bundled theme");
    expect(parsed.config.version).toBe(THEME_BUILDER_CONFIG_VERSION);
    expect(parsed.library.themes[0]?.name).toBe("Bundled theme");
    expect(validateThemeBundle(parsed)).not.toBeNull();
  });

  it("leaves all state and persisted storage unchanged for invalid bundles", () => {
    const valid = JSON.parse(useThemeBuilderStore.getState().exportConfig()) as Record<string, unknown>;
    const config = valid.config as Record<string, unknown>;
    const invalidPayloads = [
      "not json",
      "null",
      "[]",
      "{}",
      JSON.stringify({ config: {} }),
      JSON.stringify({ ...valid, bundleVersion: THEME_BUNDLE_VERSION + 1 }),
      JSON.stringify({ ...valid, app: "another-app" }),
      JSON.stringify({ ...valid, identity: { themeName: "Mismatch" } }),
      JSON.stringify({ ...valid, unexpected: true }),
      JSON.stringify({ config: { ...config, version: THEME_BUILDER_CONFIG_VERSION + 1 } }),
      JSON.stringify({ config: { ...config, appearance: "neon" } }),
      JSON.stringify({
        ...valid,
        library: { ...(valid.library as object), themes: [{ id: "bad" }] },
      }),
    ];

    for (const payload of invalidPayloads) {
      const before = snapshot();
      expect(useThemeBuilderStore.getState().importConfig(payload)).toBe(false);
      expect(snapshot()).toEqual(before);
    }
  });

  it("normalizes legacy auto appearances without persisting them", () => {
    const bundle = {
      ...createThemeBundle(
        { ...DEFAULT_THEME_BUILDER_CONFIG, appearance: "auto" as const },
        DEFAULT_THEME_LIBRARY
      ),
    };

    expect(validateThemeBundle(bundle)?.config.appearance).toBe("system");
    expect(useThemeBuilderStore.getState().importConfig(JSON.stringify(bundle))).toBe(true);
    expect(useThemeBuilderStore.getState().config.appearance).toBe("system");
    expect(localStorage.getItem(THEME_BUILDER_STORAGE_KEY)).not.toContain('"appearance":"auto"');
  });

  it("rejects libraries with dangling references or unknown keys", () => {
    expect(validateThemeLibraryStrict({ ...DEFAULT_THEME_LIBRARY, unexpected: true })).toBeNull();
    expect(
      validateThemeLibraryStrict({ ...DEFAULT_THEME_LIBRARY, recentIds: ["missing-theme"] })
    ).toBeNull();
    expect(validateThemeLibraryStrict(DEFAULT_THEME_LIBRARY)).toEqual(DEFAULT_THEME_LIBRARY);
  });
});
