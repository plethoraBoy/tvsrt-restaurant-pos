const { defineConfig, globalIgnores } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");

module.exports = defineConfig([
  globalIgnores(["dist/*", ".expo/*", "node_modules/*"]),
  expoConfig,
  {
    // global.css is resolved by Metro/NativeWind, not by Node's module resolver.
    rules: { "import/no-unresolved": "off" },
  },
]);
