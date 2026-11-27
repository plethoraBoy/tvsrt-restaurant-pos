import fs from "node:fs";
import path from "node:path";
import { projectRoot } from "./esbuild-options.mjs";

const webRoot = path.join(projectRoot, "..", "..", "pos-web");
const destination = path.join(projectRoot, "resources", "web");
const standaloneRoot = path.join(webRoot, ".next", "standalone");
const staticAssetsRoot = path.join(webRoot, ".next", "static");
const publicRoot = path.join(webRoot, "public");
const staticExportRoot = path.join(webRoot, "out");

function exists(target) {
  return fs.existsSync(target);
}

function resetDestination() {
  fs.rmSync(destination, { recursive: true, force: true });
  fs.mkdirSync(destination, { recursive: true });
  fs.writeFileSync(path.join(destination, ".gitkeep"), "");
}

function copy(source, target) {
  fs.cpSync(source, target, { recursive: true, force: true, dereference: true });
}

function findFile(root, fileName, maxDepth = 8) {
  if (!exists(root)) return undefined;

  const queue = [{ directory: root, depth: 0 }];
  while (queue.length > 0) {
    const { directory, depth } = queue.shift();
    const candidate = path.join(directory, fileName);
    if (exists(candidate) && fs.statSync(candidate).isFile()) return candidate;
    if (depth >= maxDepth) continue;

    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name === "node_modules" || entry.name === ".git") continue;
      queue.push({ directory: path.join(directory, entry.name), depth: depth + 1 });
    }
  }

  return undefined;
}

function hasExistingBundle() {
  return Boolean(
    findFile(path.join(destination, "standalone"), "server.js") ||
      exists(path.join(destination, "server.js")) ||
      exists(path.join(destination, "index.html"))
  );
}

const standaloneServer = findFile(standaloneRoot, "server.js");

if (standaloneServer) {
  resetDestination();
  copy(standaloneRoot, path.join(destination, "standalone"));

  const projectDirectory = path.dirname(standaloneServer);
  const relativeProjectDirectory = path.relative(standaloneRoot, projectDirectory);
  const bundledProjectDirectory = path.join(destination, "standalone", relativeProjectDirectory);

  if (exists(staticAssetsRoot)) copy(staticAssetsRoot, path.join(bundledProjectDirectory, ".next", "static"));
  if (exists(publicRoot)) copy(publicRoot, path.join(bundledProjectDirectory, "public"));

  console.log(`[desktop] copied Next.js standalone output into resources/web (${relativeProjectDirectory || "."})`);
} else if (exists(path.join(staticExportRoot, "index.html"))) {
  resetDestination();
  copy(staticExportRoot, destination);
  fs.writeFileSync(path.join(destination, ".gitkeep"), "");
  console.log("[desktop] copied Next.js static export into resources/web");
} else if (hasExistingBundle()) {
  console.log("[desktop] using the existing bundled web application in resources/web");
} else {
  console.error(
    [
      "[desktop] No bundled Next.js output found.",
      "Build apps/web with output: 'standalone' (preferred) or output: 'export', then run this script again.",
      `Looked in ${standaloneRoot} and ${staticExportRoot}.`
    ].join("\n")
  );
  process.exit(1);
}
