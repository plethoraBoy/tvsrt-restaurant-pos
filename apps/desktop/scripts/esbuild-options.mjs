import path from "node:path";
import { fileURLToPath } from "node:url";

export const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export function baseOptions({ entryPoint, outfile, dev = false }) {
  return {
    absWorkingDir: projectRoot,
    entryPoints: [entryPoint],
    outfile,
    bundle: true,
    platform: "node",
    format: "cjs",
    target: "node20",
    tsconfig: path.join(projectRoot, "tsconfig.json"),
    sourcemap: true,
    minify: !dev,
    legalComments: "none",
    // Native addons must stay external: esbuild rewrites their require path
    // relative to the bundle, so the packed app looks for
    // dist/build/Release/better_sqlite3.node instead of the unpacked prebuild.
    external: ["electron", "electron-updater", "better-sqlite3"],
    define: {
      "process.env.NODE_ENV": JSON.stringify(dev ? "development" : "production")
    },
    logLevel: "info"
  };
}

export const buildTargets = [
  {
    name: "main",
    options: baseOptions({
      entryPoint: "src/main/index.ts",
      outfile: "dist/main/index.js"
    })
  },
  {
    name: "preload",
    options: baseOptions({
      entryPoint: "src/preload/index.ts",
      outfile: "dist/preload/index.js"
    })
  }
];
