const fs = require("node:fs");
const path = require("node:path");
const {
  AndroidConfig,
  withAndroidColors,
  withAndroidStyles,
  withDangerousMod,
} = require("@expo/config-plugins");

const { assignColorValue } = AndroidConfig.Colors;
const { assignStylesValue } = AndroidConfig.Styles;

const SPLASH_BACKGROUND_COLOR = "splashscreen_background";
const SPLASH_DRAWABLE = "skyview_splash";
const SPLASH_LOGO = "skyview_splash_logo";

const DEFAULT_BACKGROUND_COLOR = "#0B2B33";
const DEFAULT_LOGO = "./assets/brand/png/logo-white-512.png";

/**
 * A centered logo on the official icon background. This keeps the cold-start
 * splash fully branded without requiring the optional expo-splash-screen
 * package (and its MainActivity registration) in this app.
 *
 * The supplied logo is 512x365; 224x160 dp preserves its proportion when
 * Android scales the bitmap for the current density.
 */
const SPLASH_DRAWABLE_XML = `<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
  <item android:drawable="@color/${SPLASH_BACKGROUND_COLOR}" />
  <item>
    <bitmap
      android:gravity="center"
      android:src="@drawable/${SPLASH_LOGO}"
      android:width="224dp"
      android:height="160dp" />
  </item>
</layer-list>
`;

const SPLASH_STYLE_PARENT = {
  name: "Theme.App.SplashScreen",
  parent: "AppTheme",
};

function resolveAssetPath(projectRoot, value) {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error("withSkyViewSplash: `image` must be a path to a PNG asset.");
  }
  return path.isAbsolute(value) ? value : path.resolve(projectRoot, value);
}

function withSplashResources(config, { image }) {
  return withDangerousMod(config, [
    "android",
    async (modConfig) => {
      const drawableDir = path.join(
        modConfig.modRequest.platformProjectRoot,
        "app",
        "src",
        "main",
        "res",
        "drawable",
      );
      const source = resolveAssetPath(modConfig.modRequest.projectRoot, image);
      if (!fs.existsSync(source)) {
        throw new Error(`withSkyViewSplash: splash logo not found at ${source}`);
      }

      fs.mkdirSync(drawableDir, { recursive: true });
      fs.copyFileSync(source, path.join(drawableDir, `${SPLASH_LOGO}.png`));
      fs.writeFileSync(path.join(drawableDir, `${SPLASH_DRAWABLE}.xml`), SPLASH_DRAWABLE_XML, "utf8");
      return modConfig;
    },
  ]);
}

/**
 * Adds the official Sky View splash logo and background to the generated
 * Android project. The asset is copied verbatim; only the Android drawable
 * wrapper constrains its display size.
 */
module.exports = function withSkyViewSplash(config, props = {}) {
  const backgroundColor = props.backgroundColor || DEFAULT_BACKGROUND_COLOR;
  const image = props.image || DEFAULT_LOGO;

  let result = withAndroidColors(config, (modConfig) => {
    modConfig.modResults = assignColorValue(modConfig.modResults, {
      name: SPLASH_BACKGROUND_COLOR,
      value: backgroundColor,
    });
    return modConfig;
  });

  result = withAndroidStyles(result, (modConfig) => {
    modConfig.modResults = assignStylesValue(modConfig.modResults, {
      add: true,
      name: "android:windowBackground",
      value: `@drawable/${SPLASH_DRAWABLE}`,
      parent: SPLASH_STYLE_PARENT,
    });
    return modConfig;
  });

  return withSplashResources(result, { image });
};

module.exports.SPLASH_BACKGROUND_COLOR = SPLASH_BACKGROUND_COLOR;
module.exports.SPLASH_DRAWABLE = SPLASH_DRAWABLE;
module.exports.SPLASH_LOGO = SPLASH_LOGO;
module.exports.SPLASH_DRAWABLE_XML = SPLASH_DRAWABLE_XML;
