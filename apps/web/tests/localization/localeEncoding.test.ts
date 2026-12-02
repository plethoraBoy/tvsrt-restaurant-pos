import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Guards the locale files against the regression that shipped once already:
 * both files were saved as Latin-1, so every Tamil string and every em dash
 * became mojibake ("à®šà¯‡à®µà®•à®®à¯", "â€”"). The damage is irreversible
 * because characters outside CP1252 were replaced, so it must be caught before
 * commit rather than repaired afterwards.
 */

const LOCALES_DIR = resolve(process.cwd(), "../../packages/shared/src/locales");

const readLocale = (locale: "en" | "ta") =>
  readFileSync(resolve(LOCALES_DIR, `${locale}.json`), "utf8");

/** Lead characters that only appear when UTF-8 bytes were read as Latin-1. */
const MOJIBAKE = /[ÂÃÄÅÆ]/;

const flatten = (value: unknown, prefix = "", out: Record<string, unknown> = {}) => {
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (entry && typeof entry === "object" && !Array.isArray(entry)) {
      flatten(entry, path, out);
    } else {
      out[path] = entry;
    }
  }
  return out;
};

describe("locale files", () => {
  it.each(["en", "ta"] as const)("%s.json is valid UTF-8 JSON without mojibake", (locale) => {
    const raw = readLocale(locale);
    expect(MOJIBAKE.test(raw)).toBe(false);
    expect(() => JSON.parse(raw)).not.toThrow();
  });

  it("keeps the Tamil locale Tamil rather than English fallbacks", () => {
    const ta = flatten(JSON.parse(readLocale("ta")));
    const tamil = Object.values(ta).filter(
      (value) => typeof value === "string" && /[\u0B80-\u0BFF]/.test(value),
    );
    // The file is predominantly Tamil; a mass re-encode or a wholesale English
    // fallback would collapse this count.
    expect(tamil.length).toBeGreaterThan(2000);
  });

  it("translates every English key in Tamil", () => {
    const en = flatten(JSON.parse(readLocale("en")));
    const ta = flatten(JSON.parse(readLocale("ta")));
    const missing = Object.keys(en).filter((key) => !(key in ta));
    expect(missing).toEqual([]);
  });

  it("defines the navigation group labels used by navigation.ts", () => {
    for (const locale of ["en", "ta"] as const) {
      const messages = flatten(JSON.parse(readLocale(locale)));
      for (const key of [
        "navGroups.floorTables",
        "navGroups.orders",
        "navGroups.fulfillment",
        "navGroups.afterSales",
      ]) {
        expect(messages[key], `${locale}:${key}`).toBeTruthy();
      }
    }
  });
});
