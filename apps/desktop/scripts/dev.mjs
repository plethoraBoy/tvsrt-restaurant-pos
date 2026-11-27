import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { build, context } from "esbuild";
import { buildTargets, projectRoot } from "./esbuild-options.mjs";

const require = createRequire(import.meta.url);

let electronPath;
try {
  electronPath = require("electron");
} catch {
  console.error("[desktop] Electron is not installed. Run the workspace install first.");
  process.exit(1);
}

let child = null;
let restartTimer = null;
let ignoredInitialBuilds = buildTargets.length;

function launchElectron() {
  if (child) child.kill();
  child = spawn(electronPath, ["."], {
    cwd: projectRoot,
    stdio: "inherit",
    env: { ...process.env, POS_DESKTOP_DEV: "1", NODE_ENV: "development" }
  });
  child.on("exit", (code) => {
    child = null;
    if (typeof code === "number" && code !== 0) process.exitCode = code;
  });
}

function scheduleRestart() {
  if (restartTimer) clearTimeout(restartTimer);
  restartTimer = setTimeout(launchElectron, 150);
}

for (const target of buildTargets) {
  await build({ ...target.options, minify: false, define: { "process.env.NODE_ENV": JSON.stringify("development") } });
}
launchElectron();

const contexts = [];
for (const target of buildTargets) {
  contexts.push(
    await context({
      ...target.options,
      minify: false,
      define: { "process.env.NODE_ENV": JSON.stringify("development") },
      plugins: [
        {
          name: "restart-electron",
          setup(buildContext) {
            buildContext.onEnd((result) => {
              if (result.errors.length > 0) return;
              if (ignoredInitialBuilds > 0) {
                ignoredInitialBuilds -= 1;
                return;
              }
              scheduleRestart();
            });
          }
        }
      ]
    })
  );
}

await Promise.all(contexts.map((item) => item.watch()));

async function shutdown() {
  if (restartTimer) clearTimeout(restartTimer);
  if (child) child.kill();
  await Promise.all(contexts.map((item) => item.dispose()));
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
