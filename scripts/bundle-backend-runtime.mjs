#!/usr/bin/env node
/**
 * Build a self-contained production runtime for the managed desktop gateway.
 *
 * The packaged desktop cannot boot `backend/dist/gateway.js` from the monorepo
 * because Node module resolution needs backend's production dependency tree.
 * This script stages a temporary one-workspace Yarn project, reuses the repo's
 * exact `yarn.lock` resolutions, installs only backend's production deps, then
 * copies the compiled gateway into that folder. The result is copied by
 * electron-builder into `resources/backend-dist`.
 *
 * Secrets are never embedded here: DB/JWT/CORS settings are supplied at runtime
 * from `%APPDATA%\Skyview POS\backend.env` (see docs/MOBILE_LAN_SETUP.md).
 */
import { spawnSync } from "node:child_process";
import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const yarnRelease = path.join(root, "..", ".yarn", "releases", "yarn-4.18.1.cjs");
const backendRoot = path.join(root, "..", "backend");
const staging = path.join(root, "apps", "desktop", "resources", "backend-runtime");

function run(command, args, cwd) {
  const result = spawnSync(command, args, { cwd, env: process.env, stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

const backendPkg = JSON.parse(await readFile(path.join(backendRoot, "package.json"), "utf8"));
const prismaCli = backendPkg.devDependencies?.prisma;
if (!prismaCli) throw new Error("backend package.json is missing the prisma CLI devDependency");

await rm(staging, { recursive: true, force: true });
await mkdir(path.join(staging, ".yarn", "releases"), { recursive: true });
await mkdir(path.join(staging, "backend", "prisma"), { recursive: true });

await writeFile(
  path.join(staging, "package.json"),
  JSON.stringify({ name: "backend-runtime-root", private: true, workspaces: ["backend"] }, null, 2),
);
await writeFile(
  path.join(staging, "backend", "package.json"),
  JSON.stringify(
    {
      name: backendPkg.name,
      version: backendPkg.version,
      private: true,
      // prisma is build-time only but must be installed here to generate the
      // client into this folder's node_modules; the gateway does not import it.
      dependencies: { ...backendPkg.dependencies, prisma: prismaCli },
      optionalDependencies: backendPkg.optionalDependencies,
    },
    null,
    2,
  ),
);
await cp(yarnRelease, path.join(staging, ".yarn", "releases", path.basename(yarnRelease)));
await cp(path.join(root, "..", ".yarnrc.yml"), path.join(staging, ".yarnrc.yml"));
await cp(path.join(root, "..", "yarn.lock"), path.join(staging, "yarn.lock"));
await cp(
  path.join(backendRoot, "prisma", "schema.prisma"),
  path.join(staging, "backend", "prisma", "schema.prisma"),
);

// Production-only closure from the same lockfile as the rest of the monorepo.
run(process.execPath, [path.join(staging, ".yarn", "releases", path.basename(yarnRelease)), "workspaces", "focus", backendPkg.name, "--production"], staging);

// Dummy URLs are only used by Prisma generation; no connection is made and no
// value is written into the installer. Real secrets come from the runtime env file.
const generateEnv = {
  ...process.env,
  DATABASE_URL: "postgresql://build:build@127.0.0.1:5432/build",
  DIRECT_URL: "postgresql://build:build@127.0.0.1:5432/build",
};
const generate = spawnSync(
  process.execPath,
  [path.join(staging, "node_modules", "prisma", "build", "index.js"), "generate", "--schema", path.join(staging, "backend", "prisma", "schema.prisma")],
  { cwd: staging, env: generateEnv, stdio: "inherit" },
);
if (generate.error) throw generate.error;
if (generate.status !== 0) process.exit(generate.status ?? 1);

// Compiled gateway at the folder root so `require()` resolves `node_modules`.
for (const entry of await readdir(path.join(backendRoot, "dist"), { withFileTypes: true })) {
  await cp(path.join(backendRoot, "dist", entry.name), path.join(staging, entry.name), { recursive: true });
}

// Drop build-only inputs; keep runtime code + node_modules (incl. generated client).
for (const leftover of ["backend", ".yarn", "yarn.lock", "package.json"]) {
  await rm(path.join(staging, leftover), { recursive: true, force: true });
}

console.log(`[desktop] backend runtime staged at ${staging}`);
