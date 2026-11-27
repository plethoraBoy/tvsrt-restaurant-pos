const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

// Windows CMake flattens absolute source paths into object filenames. Allow a
// shorter prefix when the default temp root would exceed MAX_PATH; ownership is
// still restricted to a created root carrying our sentinel.
const SHADOW_PREFIX = process.env.MOBILE_APK_SHADOW_PREFIX ?? "skyview-apk-";
const SENTINEL_NAME = ".restaurant-pos-apk-shadow";

function validateName(name) {
  if (typeof name !== "string" || !name) return;
  if (path.basename(name) !== name || name === "." || name === "..") {
    throw new Error("MOBILE_APK_SHADOW_NAME must be a single directory name.");
  }
}

/** Create a uniquely named build tree that this script owns outright. */
function createOwnedShadowRoot({ tmpRoot = os.tmpdir(), repoRoot, name } = {}) {
  validateName(name);
  const root = name
    ? path.join(tmpRoot, name)
    : fs.mkdtempSync(path.join(tmpRoot, SHADOW_PREFIX));
  try {
    if (name) fs.mkdirSync(root);
    fs.writeFileSync(path.join(root, SENTINEL_NAME), repoRoot, { flag: "wx" });
  } catch (error) {
    if (name) fs.rmSync(root, { recursive: true, force: true });
    throw error;
  }
  return root;
}

/**
 * Only a path created in this process, inside the OS temp directory, carrying
 * our sentinel and matching the active root may ever be removed.
 */
function isOwnedShadowRoot(root, { tmpRoot = os.tmpdir(), repoRoot, activeRoot }) {
  if (typeof root !== "string" || !root || root !== activeRoot) return false;
  const resolvedRoot = path.resolve(root);
  const resolvedTmp = path.resolve(tmpRoot);
  const relative = path.relative(resolvedTmp, resolvedRoot);
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) return false;
  const baseName = path.basename(resolvedRoot);
  const explicitName = process.env.MOBILE_APK_SHADOW_NAME;
  const hasExpectedName =
    baseName.startsWith(SHADOW_PREFIX) || (Boolean(explicitName) && baseName === explicitName);
  if (!hasExpectedName) return false;

  const sentinel = path.join(resolvedRoot, SENTINEL_NAME);
  try {
    if (!fs.statSync(sentinel).isFile()) return false;
    if (fs.readFileSync(sentinel, "utf8") !== repoRoot) return false;
  } catch {
    return false;
  }
  return true;
}

module.exports = {
  SHADOW_PREFIX,
  SENTINEL_NAME,
  createOwnedShadowRoot,
  isOwnedShadowRoot,
};
