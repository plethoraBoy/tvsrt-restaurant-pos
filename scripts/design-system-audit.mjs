#!/usr/bin/env node
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const webRoot = resolve(root, "..", "pos-web");
const scanRoots = [
  resolve(webRoot, "src", "app"),
  resolve(webRoot, "src", "components")
];

const rules = [
  { name: "hardcoded hex color", pattern: /#[0-9a-fA-F]{3,8}\b/ },
  {
    name: "hardcoded arbitrary length",
    pattern: /\[[^\]\n]*(?:\d+(?:\.\d+)?(?:px|rem|vh|vw|pt|em))[^\]\n]*\]/
  },
  { name: "hardcoded z-index", pattern: /\bz-\[\d+\]/ }
];

const violations = [];

function walk(directory) {
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) {
      if (entry !== "node_modules" && entry !== ".next") walk(path);
      continue;
    }
    if (!entry.endsWith(".tsx") || entry.includes(".test.") || entry.includes(".spec.")) continue;
    const source = readFileSync(path, "utf8");
    const lines = source.split(/\r?\n/);
    lines.forEach((line, index) => {
      for (const rule of rules) {
        if (rule.pattern.test(line)) {
          violations.push({
            file: relative(root, path).replace(/\\/g, "/"),
            line: index + 1,
            rule: rule.name,
            source: line.trim()
          });
        }
      }
    });
  }
}

for (const directory of scanRoots) walk(directory);

const duplicateTailwindConfig = [
  "tailwind.config.js",
  "tailwind.config.ts",
  "tailwind.config.mjs",
  "tailwind.config.cjs"
].find((name) => existsSync(join(webRoot, name)));

if (duplicateTailwindConfig) {
  violations.push({
    file: `apps/web/${duplicateTailwindConfig}`,
    line: 0,
    rule: "duplicate Tailwind config",
    source: "Tailwind v4 uses apps/web/postcss.config.mjs and packages/ui tokens.css"
  });
}

if (violations.length) {
  console.error("Web design-system audit failed");
  for (const violation of violations) {
    console.error(
      `  ${violation.file}:${violation.line} ${violation.rule}: ${violation.source}`
    );
  }
  process.exit(1);
}

console.log(`Web design-system audit passed (${scanRoots.length} source roots).`);
