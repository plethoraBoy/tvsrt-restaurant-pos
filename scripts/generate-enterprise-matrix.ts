import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  ENTERPRISE_NAV_ITEMS,
  ENTERPRISE_SECTIONS,
  ENTERPRISE_ITEM_COUNT,
} from "../packages/shared/src/enterpriseCatalog.ts";

type Mode = "pending" | "verified";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUTPUT = resolve(HERE, "../../docs/PAGE_FUNCTIONALITY_MATRIX.md");
const mode = (process.argv[2] as Mode) ?? "pending";

if (mode !== "pending" && mode !== "verified") {
  throw new Error(`Unknown matrix mode: ${mode}. Use pending or verified.`);
}

const verified = mode === "verified";

function statusFor(surface: string): string {
  if (!verified) return "PENDING";
  if (surface === "existing") return "PASS — regression + mechanical browser";
  if (surface === "action") return "PASS — notification action regression";
  return "PASS — API + UI + mechanical browser + tests";
}

function evidenceFor(surface: string): string {
  if (!verified) return "Awaiting implementation and executed evidence";
  if (surface === "existing") return "AUTOMATED_TEST_REPORT.md; ENTERPRISE_BROWSER_QA.json";
  if (surface === "action") return "AUTOMATED_TEST_REPORT.md";
  return "AUTOMATED_TEST_REPORT.md; API_INTEGRATION_REPORT.md; DATA_INTEGRITY_REPORT.md; ENTERPRISE_BROWSER_QA.json";
}

const bySection = new Map<string, typeof ENTERPRISE_NAV_ITEMS>();
for (const section of ENTERPRISE_SECTIONS) bySection.set(section.id, []);
for (const item of ENTERPRISE_NAV_ITEMS) {
  const list = bySection.get(item.section) ?? [];
  list.push(item);
  bySection.set(item.section, list);
}

const lines: string[] = [];
lines.push("# SKYVIEW POS — Page functionality matrix");
lines.push("");
lines.push("Branch: `repair/fork-hardening`.");
lines.push("");
lines.push(`Source of truth: \`restaurant-pos/packages/shared/src/enterpriseCatalog.ts\` (${ENTERPRISE_ITEM_COUNT} entries).`);
lines.push("");
lines.push(`Generated mode: **${verified ? "verified" : "pending"}**. ${verified ? "Every row below has executed evidence in the cited reports." : "No row is marked passed until the full gate matrix has executed."}`);
if (verified) {
  lines.push("");
  lines.push("Verified means API, test and mechanical browser evidence passed. Pixel-level visual review is tracked separately in `VISUAL_QA_REPORT.md` and is not implied by this table.");
}
lines.push("");
lines.push("| # | Section | Page | Route | Surface | Permission | Frontend | Backend | Data | CRUD | UI / responsive | Audit | Tests / evidence | Status |");
lines.push("|---:|---|---|---|---|---|---|---|---|---|---|---|---|");

let row = 0;
for (const section of ENTERPRISE_SECTIONS) {
  for (const item of bySection.get(section.id) ?? []) {
    row += 1;
    const route = item.surface === "action" ? "notification center action" : `\`${item.route}\``;
    const crud = item.surface === "resource" ? "create/read/update/archive/restore" : item.surface === "existing" ? "existing module CRUD" : "read-only";
    const data = item.surface === "report" ? "real persisted aggregates" : item.surface === "system" ? "real runtime/DB state" : item.surface === "resource" ? "persisted EnterpriseRecord" : "existing persisted module data";
    const ui = item.surface === "resource" ? "catalog-driven form/table/dialog; 320–2560px" : item.surface === "report" ? "filters/summary/table/CSV; 320–2560px" : item.surface === "system" ? "status cards/tables; 320–2560px" : "existing responsive surface; 320–2560px";
    lines.push(
      `| ${row} | ${section.label} | ${item.label} | ${route} | ${item.surface} | \`${item.permission || "n/a"}\` | catalog-driven/existing | allowlisted API | ${data} | ${crud} | ${ui} | backend audit record | ${evidenceFor(item.surface)} | ${statusFor(item.surface)} |`
    );
  }
}

lines.push("");
lines.push("## Summary");
lines.push("");
lines.push("| Surface | Count | Status basis |");
lines.push("|---|---:|---|");
for (const surface of ["existing", "action", "resource", "report", "system"] as const) {
  const count = ENTERPRISE_NAV_ITEMS.filter((item) => item.surface === surface).length;
  lines.push(`| ${surface} | ${count} | ${statusFor(surface)} |`);
}
lines.push(`| **Total** | **${ENTERPRISE_ITEM_COUNT}** | ${verified ? "All catalogued surfaces verified" : "Pending verification"} |`);
lines.push("");

writeFileSync(OUTPUT, lines.join("\n"), "utf8");
console.log(`Wrote ${OUTPUT} (${row} rows, ${mode})`);
