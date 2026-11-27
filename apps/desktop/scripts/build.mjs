import { rm } from "node:fs/promises";
import path from "node:path";
import { build } from "esbuild";
import { buildTargets, projectRoot } from "./esbuild-options.mjs";

const dev = process.argv.includes("--dev");
await rm(path.join(projectRoot, "dist"), { recursive: true, force: true });

for (const target of buildTargets) {
  await build({
    ...target.options,
    minify: !dev,
    define: {
      "process.env.NODE_ENV": JSON.stringify(dev ? "development" : "production")
    }
  });
  console.log(`[desktop] built ${target.name}`);
}
