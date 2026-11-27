import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildErrorHtml, resolveErrorPageLocale, writeErrorPage } from "../src/main/error-page";

describe("localized desktop error page", () => {
  it("resolves only the supported locale codes", () => {
    expect(resolveErrorPageLocale("ta-IN")).toBe("ta");
    expect(resolveErrorPageLocale("en-US")).toBe("en");
    expect(resolveErrorPageLocale(undefined)).toBe("en");
  });

  it("renders English and Tamil text from the shared catalogs", () => {
    expect(buildErrorHtml("en", "http://localhost:3000")).toContain("Unable to load the POS");
    const tamil = buildErrorHtml("ta", "http://localhost:3000");
    expect(tamil).toContain("POS-ஐ ஏற்ற முடியவில்லை");
    expect(tamil).toContain('lang="ta"');
  });

  it("escapes URLs before embedding them", () => {
    const html = buildErrorHtml("en", "http://localhost:3000/?x=<script>");
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });

  it("writes a localized file into a writable directory", () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "pos-error-page-test-"));
    const file = writeErrorPage(directory, "ta", "http://localhost:3000");
    expect(path.basename(file)).toBe("error-ta.html");
    expect(fs.readFileSync(file, "utf8")).toContain("POS-ஐ ஏற்ற முடியவில்லை");
  });
});
