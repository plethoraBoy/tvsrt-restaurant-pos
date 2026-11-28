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

  it("makes native commands buildable on Windows paths with spaces", () => {
    const source = [
      "react {",
      '    hermesCommand = "/workspace with spaces/hermesc"',
      "}",
      "",
      "android {",
      "}",
      "",
    ].join("\n");
    const patched = plugin.patchAppBuildGradle(source);

    expect(patched).toContain("hermesCommand = new File(projectRoot).toPath().relativize(hermescDir.toPath())");
    expect(patched).toContain("externalNativeBuild");
    expect(patched).toContain('version "3.31.6"');
    expect(plugin.patchAppBuildGradle(patched)).toBe(patched);
  });

  it("pins CMake for native Android libraries without delaying app configuration", () => {
    const source = 'apply plugin: "com.facebook.react.rootproject"\n';
    const patched = plugin.patchRootBuildGradle(source);

    expect(patched).toContain('plugins.withId("com.android.library")');
    expect(patched).not.toContain("com.android.application");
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
