#!/usr/bin/env node
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const catalogPath = resolve(root, "packages", "shared", "src", "locales", "en.json");
const catalog = JSON.parse(readFileSync(catalogPath, "utf8"));

function flatten(value, prefix = "", out = new Set()) {
  for (const [key, child] of Object.entries(value)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (child && typeof child === "object" && !Array.isArray(child)) flatten(child, path, out);
    else out.add(path);
  }
  return out;
}

const knownKeys = flatten(catalog);
const scanRoots = [resolve(root, "..", "pos-web", "src")];
const extensions = new Set([".ts", ".tsx"]);
const literalPattern = /\bt\(\s*(["'])([^"'\n]+)\1\s*[,)]/g;
const templatePattern = /\bt\(\s*`([^`\n]+)`\s*[,)]/g;
const namespacePattern = /(?:useTranslations|getTranslations)\(\s*(?:"([^"]+)"|\{\s*[^}]*?namespace:\s*"([^"]+)"\s*\})\s*\)/g;
const missing = new Map();
const dynamicNamespaces = new Map();

function qualify(key, namespaces) {
  const namespace = namespaces[0];
  if (!namespace || key.startsWith(`${namespace}.`)) return key;
  return `${namespace}.${key}`;
}

function record(file, key, dynamic, namespaces) {
  const resolved = qualify(key, namespaces);
  const list = dynamic ? dynamicNamespaces : missing;
  if (!list.has(resolved)) list.set(resolved, new Set());
  list.get(resolved).add(relative(root, file).replace(/\\/g, "/"));
}

function scan(file) {
  const source = readFileSync(file, "utf8");
  const namespaces = [...source.matchAll(namespacePattern)]
    .map((match) => match[1] ?? match[2])
    .filter(Boolean);
  for (const match of source.matchAll(literalPattern)) record(file, match[2], false, namespaces);
  for (const match of source.matchAll(templatePattern)) {
    const value = match[1];
    if (value.includes("${")) {
      const prefix = value.slice(0, value.indexOf("${")).replace(/\.$/, "");
      if (prefix) record(file, prefix, true, namespaces);
    } else {
      record(file, value, false, namespaces);
    }
  }
}

function walk(directory) {
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);
    const stat = statSync(path);
    if (stat.isDirectory()) {
      if (entry !== "node_modules" && entry !== ".next") walk(path);
      continue;
    }
    if (!extensions.has(extnameOf(entry))) continue;
    if (entry.includes(".test.") || entry.includes(".spec.")) continue;
    scan(path);
  }
}

function extnameOf(name) {
  const index = name.lastIndexOf(".");
  return index < 0 ? "" : name.slice(index);
}

for (const directory of scanRoots) walk(directory);

const unknownStaticKeys = [...missing.entries()].filter(([key]) => !knownKeys.has(key));
const unresolvedDynamicNamespaces = [...dynamicNamespaces.entries()]
  .filter(([prefix]) => ![...knownKeys].some((key) => key.startsWith(`${prefix}.`)))
  .filter(([prefix]) => prefix.split(".").length > 0);

if (unknownStaticKeys.length || unresolvedDynamicNamespaces.length) {
  console.error("Web source references keys that are missing from en.json");
  for (const [key, files] of unknownStaticKeys) console.error(`  ${key} (${[...files].join(", ")})`);
  for (const [prefix, files] of unresolvedDynamicNamespaces) {
    console.error(`  ${prefix}.* (${[...files].join(", ")})`);
  }
  process.exit(1);
}

console.log(`Web i18n usage audit passed (${missing.size} static keys, ${dynamicNamespaces.size} dynamic namespaces).`);
