import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const plugin = require("../plugins/withAndroidBuildFixes.js") as {
  patchAppBuildGradle: (source: string) => string;
  patchRootBuildGradle: (source: string) => string;
  patchWorkletsCMake: (source: string) => string;
};

describe("android build config plugin", () => {
  it("registers the plugin in the Expo config", () => {
    const appConfig = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), "app.json"), "utf8"),
    ) as { expo: { plugins: unknown[] } };

    expect(appConfig.expo.plugins).toContain("./plugins/withAndroidBuildFixes.js");
  });

  it("makes the Hermes command relative so Windows paths with spaces work", () => {
    const source = 'react {\n    hermesCommand = "/workspace with spaces/hermesc"\n}\n';
    const patched = plugin.patchAppBuildGradle(source);

    expect(patched).toContain("hermesCommand = new File(projectRoot).toPath().relativize(hermescDir.toPath())");
    expect(plugin.patchAppBuildGradle(patched)).toBe(patched);
  });

  it("pins CMake for every native Android library module", () => {
    const source = 'apply plugin: "com.facebook.react.rootproject"\n';
    const patched = plugin.patchRootBuildGradle(source);

    expect(patched).toContain('plugins.withId("com.android.library")');
    expect(patched).toContain('version "3.31.6"');
    expect(plugin.patchRootBuildGradle(patched)).toBe(patched);
  });

  it("removes CONFIGURE_DEPENDS from Worklets source globs", () => {
    const source = [
      "file(GLOB_RECURSE WORKLETS_COMMON_CPP_SOURCES CONFIGURE_DEPENDS",
      'file(GLOB_RECURSE WORKLETS_ANDROID_CPP_SOURCES CONFIGURE_DEPENDS',
    ].join("\n");

    expect(plugin.patchWorkletsCMake(source)).toBe(
      [
        "file(GLOB_RECURSE WORKLETS_COMMON_CPP_SOURCES",
        'file(GLOB_RECURSE WORKLETS_ANDROID_CPP_SOURCES',
      ].join("\n"),
    );
  });
});
