const fs = require("fs");
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");
const { withNativeWind } = require("nativewind/metro");

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, "../..");

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(projectRoot);

// Yarn workspace monorepo: resolve packages from both app and workspace root.
config.watchFolders = [workspaceRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, "node_modules"),
  path.resolve(workspaceRoot, "node_modules"),
];

const extraNodeModules = {};
for (const dir of ["packages", "apps", "backend", "tests"]) {
  const root = path.resolve(workspaceRoot, dir);
  if (!fs.existsSync(root)) continue;
  for (const name of fs.readdirSync(root)) {
    const pkgJson = path.join(root, name, "package.json");
    if (!fs.existsSync(pkgJson)) continue;
    const pkg = JSON.parse(fs.readFileSync(pkgJson, "utf8"));
    if (pkg.name) extraNodeModules[pkg.name] = path.join(root, name);
  }
}
config.resolver.extraNodeModules = {
  ...(config.resolver.extraNodeModules ?? {}),
  ...extraNodeModules,
};

// The shared workspace packages publish their TypeScript sources and use `.js`
// specifiers for relative imports. Rewriting only those relative specifiers lets
// Metro load the real `.ts` files without changing any shared package.
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const originModulePath = context.originModulePath ?? "";
  const isSharedPackageSource =
    /[\\/]@restaurant-pos[\\/]/.test(originModulePath) ||
    /[\\/]packages[\\/]/.test(originModulePath);

  if (
    isSharedPackageSource &&
    /^\.{1,2}\//.test(moduleName) &&
    moduleName.endsWith(".js")
  ) {
    return context.resolveRequest(context, moduleName.replace(/\.js$/, ".ts"), platform);
  }

  return context.resolveRequest(context, moduleName, platform);
};

module.exports = withNativeWind(config, { input: "./global.css" });
