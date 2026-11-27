const fs = require("node:fs");
const path = require("node:path");
const { withAndroidManifest, withDangerousMod } = require("@expo/config-plugins");

/**
 * POS devices talk to the desktop-hosted backend over plain HTTP on a trusted
 * LAN, so cleartext must be enabled in release builds too. Keep the app on a
 * private Wi-Fi network; pairing tokens and short-lived JWTs protect the API.
 * No keystore, password, or backend secret is stored in this plugin.
 */
const DEBUG_MANIFEST = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
  xmlns:tools="http://schemas.android.com/tools">
  <!-- Debug builds only: allows LAN-only restaurants to reach http:// backends. -->
  <application
    android:usesCleartextTraffic="true"
    tools:replace="android:usesCleartextTraffic" />
</manifest>
`;

function debugManifestPath(platformProjectRoot) {
  return path.join(platformProjectRoot, "app", "src", "debug", "AndroidManifest.xml");
}

function writeDebugCleartextManifest(platformProjectRoot) {
  const destination = debugManifestPath(platformProjectRoot);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.writeFileSync(destination, DEBUG_MANIFEST, "utf8");
  return destination;
}

module.exports = function withCleartextTraffic(config) {
  const withReleasePolicy = withAndroidManifest(config, (modConfig) => {
    const application = modConfig.modResults.manifest.application?.[0];
    if (!application) {
      throw new Error("withCleartextTraffic: Android manifest has no <application> element.");
    }
    application.$ = application.$ || {};
    application.$["android:usesCleartextTraffic"] = "true";
    return modConfig;
  });

  return withDangerousMod(withReleasePolicy, [
    "android",
    async (modConfig) => {
      writeDebugCleartextManifest(modConfig.modRequest.platformProjectRoot);
      return modConfig;
    },
  ]);
};

module.exports.DEBUG_MANIFEST = DEBUG_MANIFEST;
module.exports.debugManifestPath = debugManifestPath;
module.exports.writeDebugCleartextManifest = writeDebugCleartextManifest;
