import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const appRoot = fileURLToPath(new URL("../", import.meta.url));
const standaloneRoot = path.join(appRoot, ".next", "standalone");

function findServerFile(root, maxDepth = 8) {
  if (!fs.existsSync(root)) return undefined;

  const queue = [{ directory: root, depth: 0 }];
  while (queue.length > 0) {
    const { directory, depth } = queue.shift();
    const candidate = path.join(directory, "server.js");
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
    if (depth >= maxDepth) continue;

    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name === "node_modules" || entry.name === ".git") continue;
      queue.push({ directory: path.join(directory, entry.name), depth: depth + 1 });
    }
  }

  return undefined;
}

const serverFile = findServerFile(standaloneRoot);
if (!serverFile) {
  console.error(
    `[web] No standalone server.js found in ${standaloneRoot}. ` +
      "Run `next build` with output: 'standalone' first."
  );
  process.exit(1);
}

const projectDirectory = path.dirname(serverFile);
const staticSource = path.join(appRoot, ".next", "static");
const publicSource = path.join(appRoot, "public");

if (fs.existsSync(staticSource)) {
  fs.cpSync(staticSource, path.join(projectDirectory, ".next", "static"), {
    recursive: true,
    force: true,
    dereference: true,
  });
}

if (fs.existsSync(publicSource)) {
  fs.cpSync(publicSource, path.join(projectDirectory, "public"), {
    recursive: true,
    force: true,
    dereference: true,
  });
}

console.log(`[web] standalone server prepared at ${path.relative(appRoot, serverFile)}`);
