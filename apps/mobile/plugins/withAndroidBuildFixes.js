const fs = require("node:fs");
const path = require("node:path");
const { createRequire } = require("node:module");
const { withDangerousMod } = require("@expo/config-plugins");

const CMAKE_MARKER = "CONFIGURE_DEPENDS";

function patchAppBuildGradle(source) {
  if (source.includes("RN's Windows Gradle task")) {
    return source;
  }
  if (!/^[ \t]*hermesCommand\s*=.*$/m.test(source)) {
    throw new Error("withAndroidBuildFixes: cannot find hermesCommand in app/build.gradle.");
  }

  const replacement = [
    `    def hermescDir = new File(["node", "--print", "require.resolve('hermes-compiler/package.json', { paths: [require.resolve('react-native/package.json')] })"].execute(null, rootDir).text.trim()).getParentFile()`,
    "    // RN's Windows Gradle task runs `cmd /c` without quoting this path; keep it relative and space-free.",
    '    hermesCommand = new File(projectRoot).toPath().relativize(hermescDir.toPath()).toString() + "/hermesc/%OS-BIN%/hermesc"',
  ].join("\n");

  return source.replace(/^[ \t]*hermesCommand\s*=.*$/m, replacement);
}

function patchWorkletsCMake(source) {
  // CMake 3.22 loops reconfiguring these globs on a Windows path with spaces.
  return source.replace(/ CONFIGURE_DEPENDS/g, "");
}

function workletsCMakePath(projectRoot) {
  const projectRequire = createRequire(path.join(projectRoot, "package.json"));
  const packageJson = projectRequire.resolve("react-native-worklets/package.json");
  return path.join(path.dirname(packageJson), "android", "CMakeLists.txt");
}

module.exports = function withAndroidBuildFixes(config) {
  return withDangerousMod(config, [
    "android",
    async (modConfig) => {
      const appBuildGradle = path.join(
        modConfig.modRequest.platformProjectRoot,
        "app",
        "build.gradle",
      );
      fs.writeFileSync(
        appBuildGradle,
        patchAppBuildGradle(fs.readFileSync(appBuildGradle, "utf8")),
        "utf8",
      );

      const cmakeLists = workletsCMakePath(modConfig.modRequest.projectRoot);
      fs.writeFileSync(cmakeLists, patchWorkletsCMake(fs.readFileSync(cmakeLists, "utf8")), "utf8");
      return modConfig;
    },
  ]);
};

module.exports.CMAKE_MARKER = CMAKE_MARKER;
module.exports.patchAppBuildGradle = patchAppBuildGradle;
module.exports.patchWorkletsCMake = patchWorkletsCMake;
module.exports.workletsCMakePath = workletsCMakePath;
