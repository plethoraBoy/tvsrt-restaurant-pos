// Agent 7 — SAFE REDIRECTED COPY of scripts/ui-alignment-audit.mjs.
// This is a QA-owned file. It preserves the original harness logic but writes
// ONLY under qa/enterprise/evidence/ui-alignment-after/** by default. It never
// edits application source. It does not assert a human visual pass.
//
// A hard guard fails fast if any resolved output path lands inside
// qa/alignment/before/** or equals docs/ui-alignment/DEFECT_REGISTER.md.
//
// Examples (cwd restaurant-pos):
//   node qa/enterprise/ui-alignment-safe.mjs --phase=final --mode=full
//   node qa/enterprise/ui-alignment-safe.mjs --phase=smoke --mode=probe --routes=2 --max-visits=4 --widths=375
//   node qa/enterprise/ui-alignment-safe.mjs --phase=custom --out=evidence/my-after-run
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { dirname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..", "..");
const BASE_URL = process.env.BASE_URL || "http://127.0.0.1:3000";
const EMAIL = process.env.QA_EMAIL || "admin@pos.com";
const PASSWORD = process.env.QA_PASSWORD || "password123";
const HASH_WIDTHS = [375, 1366];

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const value = args.find((arg) => arg.startsWith(`--${name}=`))?.split("=").slice(1).join("=");
  return value === undefined ? fallback : value;
};

// --- SAFE OUTPUT REDIRECTION + FAIL-FAST GUARD -------------------------------
const QA_DIR = resolve(ROOT, "qa", "enterprise");
const DEFAULT_OUT_REL = "qa/enterprise/evidence/ui-alignment-after";
const phase = option("phase", "run").replace(/[^A-Za-z0-9._-]/g, "-");
const outArg = option("out", option("out-dir", DEFAULT_OUT_REL));
const OUT_DIR = path.isAbsolute(outArg) ? resolve(outArg) : resolve(ROOT, outArg);
const PROTECTED_BEFORE = resolve(ROOT, "qa", "alignment", "before");
const PROTECTED_REGISTER = resolve(ROOT, "docs", "ui-alignment", "DEFECT_REGISTER.md");
const isInside = (dir, candidate) => candidate === dir || candidate.startsWith(dir + sep);
const guardOutput = (label, target) => {
  if (isInside(PROTECTED_BEFORE, target) || target === PROTECTED_REGISTER) {
    throw new Error(`REFUSED: ${label} resolves to protected path ${target}`);
  }
  if (!isInside(QA_DIR, target)) {
    throw new Error(`REFUSED: ${label} resolves outside qa/enterprise/**: ${target}`);
  }
};
const RUN_DIR = resolve(OUT_DIR, phase);
const SAFE_SHOT_DIR = resolve(RUN_DIR, "screenshots");
const REPORT_PATH = resolve(RUN_DIR, `${phase}-report.json`);
const SUMMARY_PATH = resolve(RUN_DIR, `${phase}-summary.json`);
const REGISTER_PATH = resolve(RUN_DIR, `${phase}-defect-register.md`);
const BROWSER_EVIDENCE_PATH = resolve(RUN_DIR, `${phase}-browser-evidence.json`);
for (const [label, target] of [
  ["OUT_DIR", OUT_DIR], ["screenshots", SAFE_SHOT_DIR], ["report", REPORT_PATH],
  ["summary", SUMMARY_PATH], ["register", REGISTER_PATH], ["browser evidence", BROWSER_EVIDENCE_PATH],
]) guardOutput(label, target);
const guardScreenshot = (...parts) => {
  const target = resolve(SAFE_SHOT_DIR, ...parts);
  guardOutput("screenshot", target);
  return target;
};
const SCREENSHOT_ROOT_REL = path.relative(ROOT, RUN_DIR).replace(/\\/g, "/");
// ---------------------------------------------------------------------------

const WIDTHS = option("widths", "320,375,430,768,1024,1366,1440,1920").split(",").map((value) => Number(value.trim()));
const mode = option("mode", "balanced");
const routeLimit = Number(option("routes", "0"));
const maxVisits = Number(option("max-visits", "0"));
const navTimeout = Number(option("nav-timeout", "45000"));
const settleTimeout = Number(option("settle-timeout", "4000"));
const fullThresholdMs = Number(option("full-threshold-ms", "300000"));
const concurrency = Math.max(1, Number(option("concurrency", "4")));

if (!["balanced", "full", "probe", "auto"].includes(mode)) {
  console.error(`Unsupported --mode=${mode}. Use balanced, full, probe or auto.`);
  process.exit(2);
}
if (!WIDTHS.every((width) => Number.isInteger(width))) throw new Error("Invalid width configuration");

const manifest = JSON.parse(
  execFileSync(process.execPath, [path.join(ROOT, "tests/enterprise-responsive.mjs")], {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  }),
);
const allRoutes = manifest.routes.slice();
const baseRoutes = [];
const baseSeen = new Set();
for (const route of allRoutes) {
  if (!baseSeen.has(route.baseRoute)) {
    baseSeen.add(route.baseRoute);
    baseRoutes.push(route);
  }
}
const hashRoutes = allRoutes.filter((route) => route.hash);
const selectedManifestRoutes = routeLimit > 0 ? allRoutes.slice(0, routeLimit) : allRoutes;

function redact(value) {
  return String(value)
    .replace(/(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis):\/\/[^\s"'`]+/gi, "[URL_REDACTED]")
    .replace(/file:[^\s"'`]+/gi, "[FILE_URL_REDACTED]")
    .replace(/(?:password|token|secret|api[_-]?key)\s*[=:]\s*[^\s,;"']+/gi, "[REDACTED]");
}

function slugFor(route, index) {
  const raw = route === "/en/login" ? "login" : route;
  const slug = raw
    .replace(/^\/en\//, "/")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
  return `${String(index + 1).padStart(3, "0")}-${slug || "root"}`;
}

function planVisits(decidedMode) {
  const visits = [];
  if (decidedMode === "probe") {
    for (const width of [375]) {
      for (const route of selectedManifestRoutes) visits.push({ width, route, scope: "probe" });
    }
    return visits;
  }
  if (decidedMode === "full") {
    for (const width of WIDTHS) {
      for (const route of selectedManifestRoutes) visits.push({ width, route, scope: "full" });
    }
    return visits;
  }
  for (const width of WIDTHS) {
    for (const route of baseRoutes) visits.push({ width, route, scope: "base" });
    if (HASH_WIDTHS.includes(width)) {
      for (const route of hashRoutes) visits.push({ width, route, scope: "hash-variant" });
    }
  }
  return visits;
}

async function mapWithConcurrency(items, limit, worker) {
  let cursor = 0;
  const output = [];
  const runner = async () => {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      output.push(await worker(items[index], index));
    }
  };
  await Promise.all(Array.from({ length: Math.min(Math.max(limit, 1), items.length || 1) }, runner));
  return output;
}

const PAGE_PROBE = () => {
  const round = (n) => Math.round(Number(n) * 10) / 10;
  const rectOf = (el) => {
    const r = el.getBoundingClientRect();
    return {
      x: round(r.x),
      y: round(r.y),
      right: round(r.right),
      bottom: round(r.bottom),
      width: round(r.width),
      height: round(r.height),
      centerX: round(r.x + r.width / 2),
      centerY: round(r.y + r.height / 2),
    };
  };
  const sameRect = (a, b) =>
    a && b && Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1 && Math.abs(a.width - b.width) < 1 && Math.abs(a.height - b.height) < 1;
  const visible = (el) => {
    if (!(el instanceof Element)) return false;
    const style = getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) return false;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    if (el.closest('[aria-hidden="true"], [inert]')) return false;
    return true;
  };
  const describe = (el) => {
    const classes = typeof el.className === "string" ? el.className.trim().split(/\s+/).slice(0, 5).join(".") : "";
    const text = (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 70);
    return {
      tag: el.tagName.toLowerCase(),
      id: el.id || null,
      classes: classes || null,
      text: text || null,
      ariaLabel: el.getAttribute("aria-label"),
      dataTestId: el.getAttribute("data-testid"),
      role: el.getAttribute("role"),
      name: el.getAttribute("name"),
      type: el.getAttribute("type"),
    };
  };
  const selectorOf = (item) => {
    const d = item.description ?? item;
    const bits = [d.tag];
    if (d.id) bits.push(`#${d.id}`);
    if (d.classes) bits.push(`.${d.classes.replace(/\s+/g, ".")}`);
    if (d.dataTestId) bits.push(`[data-testid="${d.dataTestId}"]`);
    if (d.ariaLabel) bits.push(`[aria-label="${d.ariaLabel}"]`);
    return bits.join("");
  };
  const collect = (selector, limit) =>
    Array.from(document.querySelectorAll(selector))
      .filter(visible)
      .slice(0, limit)
      .map((el) => ({ ...describe(el), rect: rectOf(el), element: el }));
  const compact = (item) => {
    const { element, ...rest } = item;
    return rest;
  };
  const findings = [];
  const addFinding = (type, severity, element, expected, actual, measurements) => {
    if (findings.filter((entry) => entry.type === type).length >= 18) return;
    findings.push({
      type,
      severity,
      selector: selectorOf(element),
      description: element.description ?? (element.element ? describe(element.element) : element),
      expected,
      actual,
      measurements,
    });
  };

  const headings = collect("h1, h2, h3, [role='heading']", 20);
  const headers = collect("header, [role='banner'], [data-testid*='header' i]", 10);
  const buttons = collect("button, [role='button'], a[role='button'], input[type='button'], input[type='submit']", 90);
  const isVisuallyHidden = (el) => {
    const classes = typeof el.className === "string" ? el.className : "";
    return /(^|\s)sr-only($|\s)/i.test(classes) || el.getAttribute("aria-hidden") === "true";
  };
  const cards = collect("[class~='card'], [class*=' card-'], [class*='card__'], [data-testid*='card' i]", 80).filter((item) => {
    const classes = item.classes ?? "";
    if (/discard|var\(--card/i.test(classes)) return false;
    if (isVisuallyHidden(item.element)) return false;
    if (!["div", "section", "article", "li", "main"].includes(item.tag)) return false;
    return item.rect.width * item.rect.height >= 6000;
  });
  const forms = collect("form, [role='form']", 20);
  const inputs = collect("input:not([type='hidden']), select, textarea", 90);
  const labels = collect("label, [role='label']", 90);
  const toolbars = collect("[role='toolbar'], [class*='toolbar' i], [data-testid*='toolbar' i]", 25);

  const doc = document.documentElement;
  const docOverflow = doc.scrollWidth - window.innerWidth;
  if (docOverflow > 1) {
    addFinding(
      "DOCUMENT_OVERFLOW",
      "high",
      { description: { tag: "html", classes: null, id: null, text: null, ariaLabel: null, dataTestId: null, role: null, name: null, type: null } },
      `document.scrollWidth <= innerWidth (${window.innerWidth})`,
      `document.scrollWidth=${doc.scrollWidth}; body.scrollWidth=${document.body.scrollWidth}`,
      { scrollWidth: doc.scrollWidth, bodyScrollWidth: document.body.scrollWidth, innerWidth: window.innerWidth, overflowPx: round(docOverflow) },
    );
  }

  for (const item of buttons.concat(inputs)) {
    const el = item.element;
    if (item.rect.width <= 2 || item.rect.height <= 2) {
      addFinding(
        "ZERO_SIZE_CONTROL",
        "high",
        item,
        "visible control has non-zero width and height",
        `width=${item.rect.width}px, height=${item.rect.height}px`,
        { rect: item.rect },
      );
    }
    const parent = el.parentElement;
    if (!parent || parent === document.body || parent === doc || !visible(parent)) continue;
    const ps = getComputedStyle(parent);
    if (/(auto|scroll)/.test(`${ps.overflowX} ${ps.overflowY}`)) continue;
    const pr = parent.getBoundingClientRect();
    const overflow = {
      left: round(pr.left - item.rect.x),
      right: round(item.rect.right - pr.right),
      top: round(pr.top - item.rect.y),
      bottom: round(item.rect.bottom - pr.bottom),
    };
    const worst = Math.max(overflow.left, overflow.right, overflow.top, overflow.bottom);
    if (worst > 4) {
      addFinding(
        "CONTROL_OUTSIDE_PARENT",
        "medium",
        item,
        "control rect stays within direct parent content box (<=4px tolerance)",
        `overflow L=${overflow.left} R=${overflow.right} T=${overflow.top} B=${overflow.bottom}px`,
        { control: item.rect, parent: rectOf(parent), overflow },
      );
    }
  }

  for (let i = 0; i < buttons.length; i += 1) {
    for (let j = i + 1; j < buttons.length; j += 1) {
      const a = buttons[i];
      const b = buttons[j];
      if (a.element.parentElement !== b.element.parentElement) continue;
      if (a.element.contains(b.element) || b.element.contains(a.element)) continue;
      const overlapX = Math.min(a.rect.right, b.rect.right) - Math.max(a.rect.x, b.rect.x);
      const overlapY = Math.min(a.rect.bottom, b.rect.bottom) - Math.max(a.rect.y, b.rect.y);
      if (overlapX > 4 && overlapY > 4 && overlapX * overlapY > 25) {
        addFinding(
          "BUTTON_OVERLAP",
          "high",
          a,
          "sibling buttons do not overlap",
          `overlaps sibling "${(b.text ?? b.ariaLabel ?? b.tag).slice(0, 32)}" by ${round(overlapX)}x${round(overlapY)}px`,
          { first: a.rect, second: b.rect, secondSelector: selectorOf(b), overlapX: round(overlapX), overlapY: round(overlapY) },
        );
      }
    }
  }

  for (const item of inputs) {
    const el = item.element;
    const associated = Array.from(el.labels ?? []).filter(visible);
    const labelledBy = el.getAttribute("aria-labelledby");
    const labelledByText = labelledBy
      ? labelledBy.split(/\s+/).map((id) => document.getElementById(id)?.innerText?.trim()).filter(Boolean).join(" ")
      : "";
    const ariaLabel = el.getAttribute("aria-label");
    if (!associated.length && !labelledByText && !ariaLabel) {
      addFinding(
        "LABEL_UNASSOCIATED",
        "medium",
        item,
        "input has <label for>, wrapping label, aria-label or aria-labelledby",
        "no programmatic label association found (placeholder does not count)",
        { placeholder: el.getAttribute("placeholder"), id: el.id },
      );
      continue;
    }
    if (associated.length && isVisuallyHidden(associated[0])) {
      // Screen-reader-only labels are intentionally detached visually.
    } else if (associated.length) {
      const lr = rectOf(associated[0]);
      const isSideBySide = lr.right <= item.rect.x + 8 || lr.left >= item.rect.right - 8;
      const centerDelta = Math.abs(lr.centerY - item.rect.centerY);
      if (isSideBySide && centerDelta > 6) {
        addFinding(
          "LABEL_MISALIGNED",
          "medium",
          item,
          "side-by-side label and input share a vertical center (<=6px)",
          `label centerY=${lr.centerY}px, input centerY=${item.rect.centerY}px`,
          { label: lr, input: item.rect, centerDelta: round(centerDelta) },
        );
      }
    }
  }

  const clipCandidates = headings
    .concat(buttons, labels)
    .concat(collect("span, p, a", 120));
  const seenClip = new Set();
  for (const item of clipCandidates) {
    if (seenClip.has(item.element)) continue;
    seenClip.add(item.element);
    const el = item.element;
    if (isVisuallyHidden(el)) continue;
    const style = getComputedStyle(el);
    if (el.clientWidth <= 20) continue;
    const singleLine = style.whiteSpace === "nowrap" || style.textOverflow === "ellipsis";
    if (!singleLine) continue;
    if (el.scrollWidth <= el.clientWidth + 1) continue;
    addFinding(
      "TEXT_CLIPPED",
      "medium",
      item,
      "single-line text fits its client box",
      `scrollWidth=${el.scrollWidth}px > clientWidth=${el.clientWidth}px`,
      { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth, whiteSpace: style.whiteSpace, textOverflow: style.textOverflow, rect: item.rect },
    );
  }

  const uniqueCards = cards.filter((card, index) => !cards.some((other, otherIndex) => otherIndex !== index && other.element !== card.element && card.element.contains(other.element)));
  const rows = [];
  for (const card of uniqueCards) {
    let row = rows.find((candidate) => candidate.some((member) => {
      const verticalOverlap = Math.min(member.rect.bottom, card.rect.bottom) - Math.max(member.rect.y, card.rect.y);
      return verticalOverlap > Math.min(member.rect.height, card.rect.height) * 0.6;
    }));
    if (!row) {
      row = [];
      rows.push(row);
    }
    row.push(card);
  }
  for (const row of rows) {
    if (row.length < 2) continue;
    const horizontalConflict = row.some((a, i) => row.some((b, j) => i !== j && Math.min(a.rect.right, b.rect.right) - Math.max(a.rect.x, b.rect.x) > 8));
    if (horizontalConflict) continue;
    const tops = row.map((card) => card.rect.y);
    const heights = row.map((card) => card.rect.height);
    const topSpread = round(Math.max(...tops) - Math.min(...tops));
    const heightSpread = round(Math.max(...heights) - Math.min(...heights));
    if (topSpread > 6 || heightSpread > 12) {
      addFinding(
        "CARD_ROW_MISMATCH",
        "medium",
        row[0],
        "cards sharing a visual row align top and height (<=6px / <=12px)",
        `topSpread=${topSpread}px, heightSpread=${heightSpread}px across ${row.length} cards`,
        {
          cards: row.map((card) => ({ selector: selectorOf(card), rect: card.rect })),
          topSpread,
          heightSpread,
        },
      );
    }
  }

  for (const toolbar of toolbars) {
    const controls = buttons
      .filter((button) => toolbar.element.contains(button.element))
      .sort((a, b) => a.rect.x - b.rect.x);
    if (controls.length < 2) continue;
    const centers = controls.map((control) => control.rect.centerY);
    const spread = round(Math.max(...centers) - Math.min(...centers));
    if (spread > 8) {
      addFinding(
        "TOOLBAR_CENTER_MISMATCH",
        "medium",
        toolbar,
        "toolbar controls share a vertical center (<=8px)",
        `centerY spread=${spread}px across ${controls.length} controls`,
        { toolbar: toolbar.rect, centers, controls: controls.map((control) => ({ selector: selectorOf(control), rect: control.rect })) },
      );
    }
  }

  const byParent = new Map();
  for (const button of buttons) {
    const parent = button.element.parentElement;
    if (!parent) continue;
    if (!byParent.has(parent)) byParent.set(parent, []);
    byParent.get(parent).push(button);
  }
  for (const [parent, group] of byParent) {
    if (group.length < 3) continue;
    const sorted = group.slice().sort((a, b) => a.rect.x - b.rect.x);
    const centerSpread = Math.max(...sorted.map((item) => item.rect.centerY)) - Math.min(...sorted.map((item) => item.rect.centerY));
    if (centerSpread > 10) continue;
    const gaps = [];
    for (let i = 1; i < sorted.length; i += 1) {
      const gap = round(sorted[i].rect.x - sorted[i - 1].rect.right);
      if (gap >= 0) gaps.push(gap);
    }
    if (gaps.length < 2) continue;
    const gapSpread = round(Math.max(...gaps) - Math.min(...gaps));
    if (gapSpread > 8) {
      addFinding(
        "GAP_INCONSISTENT",
        "low",
        sorted[0],
        "sibling controls in one row use a consistent gap (<=8px spread)",
        `gaps=[${gaps.join(", ")}]px, spread=${gapSpread}px`,
        { parent: describe(parent), gaps, controls: sorted.map((item) => ({ selector: selectorOf(item), rect: item.rect })) },
      );
    }
  }

  return {
    pathname: location.pathname,
    href: location.href,
    title: document.title,
    h1: headings.find((item) => item.tag === "h1")?.text ?? null,
    scrollWidth: doc.scrollWidth,
    innerWidth: window.innerWidth,
    bodyScrollWidth: document.body.scrollWidth,
    horizontalOverflow: round(docOverflow),
    theme: doc.getAttribute("data-theme"),
    geometry: {
      headings: headings.map(compact),
      headers: headers.map(compact),
      buttons: buttons.map(compact),
      cards: cards.map(compact),
      forms: forms.map(compact),
      inputs: inputs.map(compact),
      labels: labels.map(compact),
      toolbars: toolbars.map(compact),
      counts: {
        headings: headings.length,
        headers: headers.length,
        buttons: buttons.length,
        cards: cards.length,
        forms: forms.length,
        inputs: inputs.length,
        labels: labels.length,
        toolbars: toolbars.length,
      },
    },
    findings,
  };
};

const FILE_HINTS = [
  [/login/i, "apps/web/src/app/[locale]/login/page.tsx"],
  [/\/pos/, "apps/web/src/app/[locale]/(app)/pos/page.tsx"],
  [/\/orders/, "apps/web/src/app/[locale]/(app)/orders/page.tsx"],
  [/\/theme-designer/, "apps/web/src/app/[locale]/(app)/theme-designer/page.tsx -> apps/web/src/components/settings/ThemeDesignerStudio.tsx"],
  [/\/theme-builder/, "apps/web/src/app/[locale]/(app)/theme-builder/page.tsx -> apps/web/src/components/settings/ThemeBuilder.tsx"],
  [/\/enterprise\//, "apps/web/src/app/[locale]/(app)/enterprise/[key]/page.tsx"],
];

function responsibleFile(route, finding) {
  const selector = `${finding.selector ?? ""} ${finding.description?.classes ?? ""}`.toLowerCase();
  const base = route.baseRoute ?? route.route ?? "";
  const fullRoute = route.route ?? base;
  if (/user-card|nav-group|topbar-search|min-w-0\.flex-1\.truncate\.text-left/.test(selector)) return "apps/web/src/components/layout/AppLayout.tsx";
  if (/\/pos/.test(base)) {
    if (/cart|basket/.test(selector)) return "apps/web/src/components/pos/CartPanel.tsx / PosCartPanel.tsx";
    if (/menu|grid|item/.test(selector)) return "apps/web/src/components/pos/PosMenuGrid.tsx / MenuBrowser.tsx";
    if (/step|tab/.test(selector)) return "apps/web/src/components/pos/PosStepper.tsx";
    return "apps/web/src/app/[locale]/(app)/pos/page.tsx -> apps/web/src/components/pos/PosTerminal.tsx / PosTouchLayout.tsx";
  }
  if (base.startsWith("/enterprise/")) {
    if (/label|input|form|textarea|select/.test(selector)) return "apps/web/src/components/enterprise/EnterpriseResourceForm.tsx -> EnterpriseFilters.tsx";
    if (/card/.test(selector)) return "apps/web/src/components/enterprise/EnterprisePageShell.tsx / apps/web/src/app/globals.css";
    if (/toolbar|header/.test(selector)) return "apps/web/src/components/enterprise/EnterprisePageShell.tsx";
    return "apps/web/src/app/[locale]/(app)/enterprise/[key]/page.tsx -> apps/web/src/components/enterprise/EnterpriseResourceWorkspace.tsx / EnterpriseReportWorkspace.tsx / EnterpriseSystemWorkspace.tsx";
  }
  for (const [pattern, file] of FILE_HINTS) {
    if (pattern.test(fullRoute)) return file;
  }
  const pageMap = {
    "/": "apps/web/src/app/[locale]/(app)/page.tsx",
    "/admin": "apps/web/src/app/[locale]/(app)/admin/page.tsx",
    "/analytics": "apps/web/src/app/[locale]/(app)/analytics/page.tsx",
    "/audit": "apps/web/src/app/[locale]/(app)/audit/page.tsx",
    "/automation": "apps/web/src/app/[locale]/(app)/automation/page.tsx -> apps/web/src/components/automation/AutomationWorkspace.tsx",
    "/branches": "apps/web/src/app/[locale]/(app)/branches/page.tsx",
    "/business-settings": "apps/web/src/app/[locale]/(app)/business-settings/page.tsx -> apps/web/src/components/advanced/BusinessSettingsPanel.tsx",
    "/customers": "apps/web/src/app/[locale]/(app)/customers/page.tsx",
    "/discounts": "apps/web/src/app/[locale]/(app)/discounts/page.tsx",
    "/drafts": "apps/web/src/app/[locale]/(app)/drafts/page.tsx -> apps/web/src/components/advanced/DraftsPanel.tsx",
    "/integrations": "apps/web/src/app/[locale]/(app)/integrations/page.tsx -> apps/web/src/components/integrations/IntegrationWorkspace.tsx",
    "/inventory": "apps/web/src/app/[locale]/(app)/inventory/page.tsx",
    "/invoices": "apps/web/src/app/[locale]/(app)/invoices/page.tsx",
    "/kitchen": "apps/web/src/app/[locale]/(app)/kitchen/page.tsx -> apps/web/src/components/kitchen/KitchenBoard.tsx",
    "/loyalty": "apps/web/src/app/[locale]/(app)/loyalty/page.tsx -> apps/web/src/components/advanced/LoyaltyPanel.tsx",
    "/purchase-orders": "apps/web/src/app/[locale]/(app)/purchase-orders/page.tsx",
    "/recipes": "apps/web/src/app/[locale]/(app)/recipes/page.tsx -> apps/web/src/components/advanced/RecipesPanel.tsx",
    "/refunds": "apps/web/src/app/[locale]/(app)/refunds/page.tsx",
    "/reports": "apps/web/src/app/[locale]/(app)/reports/page.tsx",
    "/reservations": "apps/web/src/app/[locale]/(app)/reservations/page.tsx",
    "/settings": "apps/web/src/app/[locale]/(app)/settings/page.tsx",
    "/shifts": "apps/web/src/app/[locale]/(app)/shifts/page.tsx",
    "/staff": "apps/web/src/app/[locale]/(app)/staff/page.tsx",
    "/stations": "apps/web/src/app/[locale]/(app)/stations/page.tsx -> apps/web/src/components/advanced/StationsPanel.tsx",
    "/tables": "apps/web/src/app/[locale]/(app)/tables/page.tsx",
    "/taxes": "apps/web/src/app/[locale]/(app)/taxes/page.tsx",
    "/waste": "apps/web/src/app/[locale]/(app)/waste/page.tsx -> apps/web/src/components/advanced/WastePanel.tsx",
  };
  if (pageMap[base]) return pageMap[base];
  if (/header|toolbar|nav|sidebar|theme/.test(selector)) return "apps/web/src/components/layout/AppLayout.tsx / apps/web/src/components/layout/ThemeToggle.tsx";
  if (/card/.test(selector)) return "apps/web/src/app/globals.css / page-specific card styles";
  return "apps/web/src/app/[locale]/(app)/page.tsx (route owner to be confirmed)";
}

function correctionFor(type) {
  const map = {
    DOCUMENT_OVERFLOW: "Constrain the offending layout to the viewport (min-w-0 / flex wrap / overflow-x handling) at this breakpoint.",
    CONTROL_OUTSIDE_PARENT: "Correct the control's container sizing or positioning so its rect is contained at this breakpoint.",
    ZERO_SIZE_CONTROL: "Give the control explicit intrinsic dimensions or remove it from the rendered tree at this breakpoint.",
    BUTTON_OVERLAP: "Restore sibling flow layout or add spacing/visibility rules so buttons do not intersect.",
    LABEL_UNASSOCIATED: "Associate the input with a label using label[for], a wrapping label, aria-label or aria-labelledby.",
    LABEL_MISALIGNED: "Align the associated label and input centers, or stack them consistently.",
    CARD_ROW_MISMATCH: "Normalize card tops and heights for cards rendered in the same visual row.",
    TEXT_CLIPPED: "Allow wrapping, reduce text size, or widen the single-line container without overflowing the viewport.",
    TOOLBAR_CENTER_MISMATCH: "Use one flex alignment baseline (items-center) for all controls inside the toolbar.",
    GAP_INCONSISTENT: "Use a single spacing token/gap utility for sibling controls in the row.",
  };
  return map[type] ?? "Investigate and normalize the measured geometry at this breakpoint.";
}

function hypothesisFor(type, finding) {
  if (type === "DOCUMENT_OVERFLOW") return "A child uses fixed/min width, nowrap or absolute positioning without a mobile constraint; exact component needs visual confirmation.";
  if (type === "CARD_ROW_MISMATCH") return "Cards likely rely on content-driven heights or independent margins instead of a shared grid row alignment.";
  if (type === "TOOLBAR_CENTER_MISMATCH" || type === "GAP_INCONSISTENT") return "Toolbar siblings likely mix spacing utilities or icon/button sizes without a shared flex baseline.";
  if (type === "LABEL_UNASSOCIATED" || type === "LABEL_MISALIGNED") return "Form controls likely use placeholder-only labelling or mixed horizontal/vertical label layout.";
  if (type === "BUTTON_OVERLAP" || type === "CONTROL_OUTSIDE_PARENT") return "Absolute/flex positioning or hidden-overflow container at this breakpoint is the likely cause.";
  if (type === "TEXT_CLIPPED") return "nowrap/ellipsis styling is likely applied without sufficient width at this breakpoint.";
  return `Measured ${finding.type} indicates a breakpoint/layout rule mismatch; root cause not proven by DOM metrics alone.`;
}

function markdownCell(value) {
  return String(value ?? "")
    .replace(/\|/g, "\\|")
    .replace(/\r?\n/g, " ")
    .slice(0, 260);
}

async function launchBrowser() {
  try {
    return await chromium.launch({ channel: "chrome", headless: true });
  } catch {
    return await chromium.launch({ headless: true });
  }
}

async function signIn(page, width) {
  let lastError;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      await page.goto(`${BASE_URL}/en/login`, { waitUntil: "domcontentloaded", timeout: navTimeout });
      await page.locator('input[name="identifier"]').first().fill(EMAIL, { timeout: 12000 });
      await page.locator('input[name="password"]').fill(PASSWORD, { timeout: 12000 });
      await page.locator('button[type="submit"]').first().click({ timeout: 12000 });
      await page.waitForFunction(
        () => !location.pathname.includes("/login") && Boolean(document.querySelector('a[href^="/en/"]')),
        undefined,
        { timeout: 25000 },
      );
      return { width, signedIn: true, attempt: attempt + 1 };
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error(`Sign-in failed at ${width}px: ${redact(lastError?.message ?? lastError)}`);
}

function writeRegister(report) {
  const browserEvidence = existsSync(BROWSER_EVIDENCE_PATH)
    ? JSON.parse(readFileSync(BROWSER_EVIDENCE_PATH, "utf8"))
    : null;
  const lines = [];
  lines.push("# UI Alignment Defect Register (QA-safe AFTER capture)");
  lines.push("");
  lines.push(`- Generated: ${report.executedAt}`);
  lines.push(`- Base URL: ${BASE_URL}`);
  lines.push(`- Phase: \`${phase}\`; output: \`${SCREENSHOT_ROOT_REL}\`.`);
  lines.push(`- Coverage mode: \`${report.coverage.mode}\` (${report.coverage.completedVisits - report.coverage.loginVisits} authenticated route visits + ${report.coverage.loginVisits} unauthenticated login visits = ${report.coverage.completedVisits} total captures)`);
  lines.push(`- Visual pass: **NOT CLAIMED**. Rows come from DOM geometry and runtime telemetry; every row stays OPEN until a human verifies a fix.`);
  lines.push(`- Screenshots: \`${SCREENSHOT_ROOT_REL}/screenshots/<width>/<slug>.png\`; login: \`${SCREENSHOT_ROOT_REL}/screenshots/login-<width>.png\`.`);
  lines.push("");
  lines.push("## Coverage");
  lines.push("");
  lines.push(`- Requested manifest routes: ${report.coverage.manifestRoutes} (unique base routes: ${report.coverage.uniqueBaseRoutes}, hash variants: ${report.coverage.hashVariants}).`);
  lines.push(`- Widths: ${WIDTHS.join(", ")}px. Heights: 844px for 320/375/430, 900px otherwise.`);
  lines.push(`- Executed route visits: ${report.coverage.completedVisits}; errors: ${report.coverage.failedVisits}.`);
  for (const width of WIDTHS) {
    const stats = report.coverage.byWidth[String(width)] ?? { visited: 0, base: 0, hash: 0, defects: 0 };
    lines.push(`  - ${width}px: ${stats.visited} route visits (${stats.base} base, ${stats.hash} hash variants), ${stats.defects} defect rows.`);
  }
  if (report.coverage.gaps.length) {
    lines.push("- Coverage gaps: " + report.coverage.gaps.join("; "));
  } else {
    lines.push("- Coverage gaps: none for the executed mode.");
  }
  lines.push("");
  lines.push("## Counts by defect type");
  lines.push("");
  lines.push("| Type | Rows |");
  lines.push("| --- | ---: |");
  for (const [type, count] of Object.entries(report.countsByType).sort((a, b) => b[1] - a[1])) {
    lines.push(`| ${type} | ${count} |`);
  }
  lines.push("");
  lines.push("## Counts by route (top 40)");
  lines.push("");
  lines.push("| Route | Width | Defect rows |");
  lines.push("| --- | ---: | ---: |");
  const routeCounts = Object.entries(report.countsByRoute)
    .map(([key, value]) => {
      const [route, width] = key.split("::");
      return { route, width, count: value };
    })
    .sort((a, b) => b.count - a.count || a.route.localeCompare(b.route))
    .slice(0, 40);
  for (const entry of routeCounts) lines.push(`| ${markdownCell(entry.route)} | ${entry.width} | ${entry.count} |`);
  lines.push("");
  lines.push("## Defect register");
  lines.push("");
  lines.push("| # | Page | Component/selector | Screenshot | Expected position | Actual position / measurements | Alignment problem | Root cause hypothesis | Responsible file (hypothesis) | Required correction | Verification status |");
  lines.push("| ---: | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |");
  for (const [index, defect] of report.defects.entries()) {
    lines.push(
      `| ${index + 1} | ${markdownCell(defect.page)} | ${markdownCell(defect.selector)} | ${markdownCell(defect.screenshot)} | ${markdownCell(defect.expectedPosition)} | ${markdownCell(defect.actualPosition)} | ${markdownCell(defect.alignmentProblem)} | ${markdownCell(defect.rootCauseHypothesis)} | ${markdownCell(defect.responsibleFile)} | ${markdownCell(defect.requiredCorrection)} | ${defect.verificationStatus} |`,
    );
  }
  if (!report.defects.length) lines.push("| 0 | - | - | - | - | - | No geometry defects detected by the rules in this harness | - | - | - | OPEN |");
  lines.push("");
  lines.push("## Runtime / console evidence");
  lines.push("");
  const runtime = report.runtimeErrors.slice(0, 80);
  if (!runtime.length) {
    lines.push("No console errors, page errors or failed requests were captured by the Playwright harness.");
  } else {
    lines.push("| Page | Width | Kind | Detail |");
    lines.push("| --- | ---: | --- | --- |");
    for (const entry of runtime) {
      lines.push(`| ${markdownCell(entry.page)} | ${entry.width} | ${entry.kind} | ${markdownCell(entry.detail)} |`);
    }
  }
  lines.push("");
  lines.push("## In-app browser inspection");
  lines.push("");
  if (!browserEvidence) {
    lines.push("In-app browser evidence was not available at report generation time.");
  } else {
    lines.push(`- Browser tabs opened: ${browserEvidence.pages.length}. Screenshots: ${browserEvidence.screenshots.length}.`);
    lines.push(`- Screenshot paths are desktop-app server-local captures copied into \`${SCREENSHOT_ROOT_REL}/browser/\` via \`files.get\` where available.`);
    lines.push(`- Console errors recorded: ${browserEvidence.consoleErrors.length}.`);
    if (browserEvidence.note) lines.push(`- Note: ${browserEvidence.note}`);
    lines.push("");
    lines.push("| Page | Screenshot | Console errors |");
    lines.push("| --- | --- | --- |");
    for (const entry of browserEvidence.pages) {
      lines.push(`| ${markdownCell(entry.page)} | ${markdownCell(entry.screenshot)} | ${markdownCell((entry.consoleErrors ?? []).join(" / ") || "none")} |`);
    }
  }
  lines.push("");
  lines.push("## Method limits");
  lines.push("");
  lines.push("- Geometry is measured with getBoundingClientRect after DOMContentLoaded/network-idle settle. No pixel-level human review is implied.");
  lines.push("- Root cause hypotheses and responsible files are inferred from selectors/routes; they are not proven source attributions.");
  lines.push("- Hidden/inert dialogs and scroll containers are excluded from parent-bounds checks; intentionally absolute overlays can still be flagged for review.");
  writeFileSync(REGISTER_PATH, `${lines.join("\n")}\n`, "utf8");
}

async function run() {
  const executedAt = new Date().toISOString();
  mkdirSync(SAFE_SHOT_DIR, { recursive: true });
  mkdirSync(REGISTER_PATH.replace(/[^\\/]+$/, ""), { recursive: true });

  const browser = await launchBrowser();
  const results = [];
  const defects = [];
  const runtimeErrors = [];
  const screenshots = [];
  const signIns = [];
  let modeUsed = mode;
  let visits = planVisits(mode);
  if (maxVisits > 0) visits = visits.slice(0, maxVisits);
  const startedAt = Date.now();

  try {
    // Unauthenticated login pass: one fresh context per exact width.
    await mapWithConcurrency(WIDTHS, concurrency, async (width) => {
      const context = await browser.newContext({ viewport: { width, height: width < 768 ? 844 : 900 }, locale: "en-US" });
      const page = await context.newPage();
      const consoleErrors = [];
      const pageErrors = [];
      const failedRequests = [];
      page.setDefaultTimeout(12000);
      page.on("console", (message) => { if (message.type() === "error") consoleErrors.push(redact(message.text())); });
      page.on("pageerror", (error) => pageErrors.push(redact(error?.stack ?? error?.message ?? error)));
      page.on("requestfailed", (request) => {
        const reason = request.failure()?.errorText ?? "FAILED";
        if (/ERR_ABORTED|NS_BINDING_ABORTED/i.test(reason)) return;
        failedRequests.push(`${redact(reason)} ${redact(request.url())}`);
      });
      page.on("response", (response) => { if (response.status() >= 400) failedRequests.push(`${response.status()} ${redact(response.url())}`); });
      const shot = `${SCREENSHOT_ROOT_REL}/screenshots/login-${width}.png`;
      let loginResult;
      try {
        await page.goto(`${BASE_URL}/en/login`, { waitUntil: "domcontentloaded", timeout: navTimeout });
        await page.waitForLoadState("networkidle", { timeout: settleTimeout }).catch(() => {});
        const probe = await page.evaluate(PAGE_PROBE);
        await page.screenshot({ path: guardScreenshot(`login-${width}.png`) });
        screenshots.push(shot);
        loginResult = { route: "/en/login", width, probe, screenshot: shot, outcome: "CAPTURED" };
        for (const finding of probe.findings) {
          defects.push(buildDefect("/en/login", "login", width, finding, `${SCREENSHOT_ROOT_REL}/screenshots/login-${width}.png`));
        }
        for (const kind of ["console", "pageerror", "request"]) {
          const entries = kind === "console" ? consoleErrors : kind === "pageerror" ? pageErrors : failedRequests;
          for (const detail of entries.slice(0, 20)) runtimeErrors.push({ page: "/en/login", width, kind, detail });
        }
      } catch (error) {
        loginResult = { route: "/en/login", width, outcome: "ERROR", error: redact(error?.message ?? error) };
        runtimeErrors.push({ page: "/en/login", width, kind: "harness", detail: redact(error?.message ?? error) });
      }
      results.push({ ...loginResult, auth: false, consoleErrors, pageErrors, failedRequests });
      await context.close();
    });

    // Authenticated pass: create contexts and sign in sequentially (one login
    // per viewport context), then visit routes concurrently per context.
    const auditContexts = [];
    for (const width of WIDTHS) {
      const widthVisits = visits.filter((visit) => visit.width === width);
      if (!widthVisits.length) continue;
      const context = await browser.newContext({ viewport: { width, height: width < 768 ? 844 : 900 }, locale: "en-US" });
      await context.addInitScript((storage) => {
        for (const [key, value] of Object.entries(storage)) window.localStorage.setItem(key, value);
      }, {
        theme: "light",
        pos_navigation_v1: JSON.stringify({ collapsed: false, expanded: {}, layout: "standard", mobileMode: "bottom", surface: "solid", favorites: [], pinned: [], recent: [] }),
      });
      const page = await context.newPage();
      page.setDefaultTimeout(12000);
      page.setDefaultNavigationTimeout(navTimeout);
      const telemetry = { consoleErrors: [], pageErrors: [], failedRequests: [] };
      page.on("console", (message) => { if (message.type() === "error") telemetry.consoleErrors.push(redact(message.text())); });
      page.on("pageerror", (error) => telemetry.pageErrors.push(redact(error?.stack ?? error?.message ?? error)));
      page.on("requestfailed", (request) => {
        const reason = request.failure()?.errorText ?? "FAILED";
        if (/ERR_ABORTED|NS_BINDING_ABORTED/i.test(reason)) return;
        telemetry.failedRequests.push(`${redact(reason)} ${redact(request.url())}`);
      });
      page.on("response", (response) => { if (response.status() >= 400) telemetry.failedRequests.push(`${response.status()} ${redact(response.url())}`); });

      try {
        signIns.push(await signIn(page, width));
        auditContexts.push({ width, context, page, widthVisits, telemetry });
      } catch (error) {
        const detail = redact(error?.message ?? error);
        runtimeErrors.push({ page: "sign-in", width, kind: "harness", detail });
        for (const visit of widthVisits) {
          results.push({ route: visit.route.route, width, scope: visit.scope, auth: true, outcome: "SIGN_IN_FAILED", error: detail, findings: [] });
        }
        await context.close();
      }
    }

    await mapWithConcurrency(auditContexts, concurrency, async ({ width, context, page, widthVisits, telemetry }) => {
      for (const visit of widthVisits) {
        telemetry.consoleErrors = [];
        telemetry.pageErrors = [];
        telemetry.failedRequests = [];
        const route = visit.route;
        const slug = slugFor(route.route, allRoutes.findIndex((candidate) => candidate.route === route.route));
        const screenshotRel = `${SCREENSHOT_ROOT_REL}/screenshots/${width}/${slug}.png`;
        const result = {
          route: route.route,
          baseRoute: route.baseRoute,
          width,
          scope: visit.scope,
          keys: route.keys,
          auth: true,
          screenshot: screenshotRel,
          outcome: "ERROR",
          findings: [],
        };
        try {
          await page.goto(`${BASE_URL}/en${route.route}`, { waitUntil: "domcontentloaded", timeout: navTimeout });
          await page.waitForLoadState("networkidle", { timeout: settleTimeout }).catch(() => {});
          const probe = await page.evaluate(PAGE_PROBE);
          await page.screenshot({ path: guardScreenshot(String(width), `${slug}.png`) });
          screenshots.push(screenshotRel);
          const authRedirect = new URL(page.url()).pathname === "/en/login";
          Object.assign(result, {
            finalUrl: redact(page.url()),
            probe,
            outcome: authRedirect ? "AUTH_REDIRECT" : "CAPTURED",
            consoleErrors: telemetry.consoleErrors,
            pageErrors: telemetry.pageErrors,
            failedRequests: telemetry.failedRequests,
          });
          for (const finding of probe.findings) {
            defects.push(buildDefect(route.route, route.keys?.[0] ?? route.baseRoute, width, finding, screenshotRel));
          }
          for (const kind of ["console", "pageerror", "request"]) {
            const entries = kind === "console" ? telemetry.consoleErrors : kind === "pageerror" ? telemetry.pageErrors : telemetry.failedRequests;
            for (const detail of entries.slice(0, 20)) runtimeErrors.push({ page: route.route, width, kind, detail });
          }
        } catch (error) {
          result.error = redact(error?.message ?? error);
          runtimeErrors.push({ page: route.route, width, kind: "harness", detail: result.error });
          await page.screenshot({ path: guardScreenshot(String(width), `${slug}-error.png`) }).catch(() => {});
        }
        results.push(result);
        if (results.length % 100 === 0) console.log(`Progress: ${results.length}/${visits.length + WIDTHS.length} captures`);
      }
      await context.close();
    });
  } finally {
    await browser.close();
  }

  const elapsedMs = Date.now() - startedAt;
  if (mode === "auto" && elapsedMs <= fullThresholdMs) {
    modeUsed = "full";
  } else if (mode === "auto") {
    modeUsed = "balanced-executed-after-time-threshold";
  }

  const countsByType = {};
  const countsByRoute = {};
  const countsByWidth = {};
  for (const defect of defects) {
    countsByType[defect.type] = (countsByType[defect.type] ?? 0) + 1;
    const routeKey = `${defect.page}::${defect.width}`;
    countsByRoute[routeKey] = (countsByRoute[routeKey] ?? 0) + 1;
    countsByWidth[String(defect.width)] = (countsByWidth[String(defect.width)] ?? 0) + 1;
  }
  const byWidth = {};
  for (const width of WIDTHS) {
    const subset = results.filter((result) => result.width === width && result.auth);
    byWidth[String(width)] = {
      visited: subset.length,
      base: subset.filter((result) => !String(result.route).includes("#")).length,
      hash: subset.filter((result) => String(result.route).includes("#")).length,
      captured: subset.filter((result) => result.outcome === "CAPTURED").length,
      defects: countsByWidth[String(width)] ?? 0,
    };
  }
  const executedRouteKeys = new Set(results.filter((result) => result.auth).map((result) => result.route));
  const gaps = [];
  if (modeUsed.startsWith("balanced")) {
    for (const width of WIDTHS) {
      if (HASH_WIDTHS.includes(width)) continue;
      gaps.push(`${width}px: ${hashRoutes.length} hash-variant routes intentionally not visited (balanced mode)`);
    }
  }
  if (routeLimit > 0) gaps.push(`--routes=${routeLimit} limited execution to the first ${routeLimit} manifest routes`);
  if (maxVisits > 0) gaps.push(`--max-visits=${maxVisits} truncated the visit plan`);

  const report = {
    schema: "skyview.ui-alignment.safe-after-report/v1",
    executedAt,
    baseUrl: BASE_URL,
    phase,
    outputDirectory: SCREENSHOT_ROOT_REL,
    visualPass: null,
    note: "Mechanical geometry and runtime evidence only. No visual approval is claimed.",
    coverage: {
      mode: modeUsed,
      manifestRoutes: allRoutes.length,
      selectedManifestRoutes: selectedManifestRoutes.length,
      uniqueBaseRoutes: baseRoutes.length,
      hashVariants: hashRoutes.length,
      widths: WIDTHS,
      heights: Object.fromEntries(WIDTHS.map((width) => [width, width < 768 ? 844 : 900])),
      loginVisits: WIDTHS.length,
      requestedVisits: visits.length + WIDTHS.length,
      completedVisits: results.length,
      capturedVisits: results.filter((result) => result.outcome === "CAPTURED").length,
      failedVisits: results.filter((result) => result.outcome === "ERROR" || result.outcome === "SIGN_IN_FAILED").length,
      authRedirectVisits: results.filter((result) => result.outcome === "AUTH_REDIRECT").length,
      routesCovered: executedRouteKeys.size,
      byWidth,
      gaps,
      elapsedMs,
    },
    signIns,
    screenshots,
    countsByType,
    countsByRoute,
    countsByWidth,
    runtimeErrors,
    defects,
    results,
  };
  mkdirSync(dirname(REPORT_PATH), { recursive: true });
  writeFileSync(REPORT_PATH, `${JSON.stringify(report, null, 2)}\n`, "utf8");

  const passVisits = results.filter((result) => result.outcome === "CAPTURED" && (result.probe?.findings?.length ?? 0) === 0 && (result.consoleErrors?.length ?? 0) === 0 && (result.pageErrors?.length ?? 0) === 0 && (result.failedRequests?.length ?? 0) === 0).length;
  const summary = {
    schema: "skyview.ui-alignment.summary/v1",
    executedAt,
    phase,
    outputDirectory: SCREENSHOT_ROOT_REL,
    mode: modeUsed,
    visualPass: null,
    pass: passVisits,
    fail: results.length - passVisits,
    total: results.length,
    defectRows: defects.length,
    consoleErrors: runtimeErrors.filter((entry) => entry.kind === "console").length,
    pageErrors: runtimeErrors.filter((entry) => entry.kind === "pageerror").length,
    failedRequests: runtimeErrors.filter((entry) => entry.kind === "request").length,
    harnessErrors: runtimeErrors.filter((entry) => entry.kind === "harness").length,
    documentOverflowVisits: results.filter((result) => Number(result.probe?.horizontalOverflow) > 1).length,
    coverage: report.coverage,
    topDefectTypes: Object.entries(countsByType).sort((a, b) => b[1] - a[1]).slice(0, 10),
  };
  writeFileSync(SUMMARY_PATH, `${JSON.stringify(summary, null, 2)}\n`, "utf8");
  writeRegister(report);
  console.log(`Audit complete: ${results.length} visits, ${defects.length} defect rows, ${summary.fail} failing visits, ${elapsedMs}ms`);
  console.log(`Wrote ${path.relative(ROOT, REPORT_PATH)}, ${path.relative(ROOT, SUMMARY_PATH)}, ${path.relative(ROOT, REGISTER_PATH)}`);
  if (summary.harnessErrors > 0) process.exitCode = 1;
}

function buildDefect(page, component, width, finding, screenshot) {
  return {
    id: `${page}:${width}:${finding.type}:${finding.selector}`.slice(0, 240),
    type: finding.type,
    page,
    width,
    component,
    selector: finding.selector,
    screenshot,
    expectedPosition: finding.expected,
    actualPosition: finding.actual,
    measurements: finding.measurements,
    alignmentProblem: finding.type,
    severity: finding.severity,
    rootCauseHypothesis: hypothesisFor(finding.type, finding),
    responsibleFile: responsibleFile({ route: page, baseRoute: page.split("#")[0] }, finding),
    requiredCorrection: correctionFor(finding.type),
    verificationStatus: "OPEN",
  };
}

function rebuildFromReport() {
  const report = JSON.parse(readFileSync(REPORT_PATH, "utf8"));
  for (const defect of report.defects) {
    const route = allRoutes.find((candidate) => candidate.route === defect.page) ?? { route: defect.page, baseRoute: String(defect.page).split("#")[0] };
    defect.responsibleFile = responsibleFile(route, { type: defect.type, selector: defect.selector });
  }
  let correctedAuthRedirects = 0;
  for (const result of report.results) {
    if (result.outcome !== "AUTH_REDIRECT" || !result.finalUrl) continue;
    let pathname = "";
    try {
      pathname = new URL(result.finalUrl).pathname;
    } catch {
      pathname = "";
    }
    if (pathname !== "/en/login") {
      result.outcome = "CAPTURED";
      correctedAuthRedirects += 1;
    }
  }
  report.coverage.capturedVisits = report.results.filter((result) => result.outcome === "CAPTURED").length;
  report.coverage.failedVisits = report.results.filter((result) => result.outcome === "ERROR" || result.outcome === "SIGN_IN_FAILED").length;
  report.coverage.authRedirectVisits = report.results.filter((result) => result.outcome === "AUTH_REDIRECT").length;
  for (const width of WIDTHS) {
    const subset = report.results.filter((result) => result.width === width && result.auth);
    report.coverage.byWidth[String(width)] = {
      visited: subset.length,
      base: subset.filter((result) => !String(result.route).includes("#")).length,
      hash: subset.filter((result) => String(result.route).includes("#")).length,
      captured: subset.filter((result) => result.outcome === "CAPTURED").length,
      defects: report.defects.filter((defect) => defect.width === width).length,
    };
  }
  const passVisits = report.results.filter((result) => result.outcome === "CAPTURED" && (result.probe?.findings?.length ?? 0) === 0 && (result.consoleErrors?.length ?? 0) === 0 && (result.pageErrors?.length ?? 0) === 0 && (result.failedRequests?.length ?? 0) === 0).length;
  const summary = {
    schema: "skyview.ui-alignment.summary/v1",
    executedAt: report.executedAt,
    mode: report.coverage.mode,
    visualPass: null,
    pass: passVisits,
    fail: report.results.length - passVisits,
    total: report.results.length,
    defectRows: report.defects.length,
    consoleErrors: report.runtimeErrors.filter((entry) => entry.kind === "console").length,
    pageErrors: report.runtimeErrors.filter((entry) => entry.kind === "pageerror").length,
    failedRequests: report.runtimeErrors.filter((entry) => entry.kind === "request").length,
    harnessErrors: report.runtimeErrors.filter((entry) => entry.kind === "harness").length,
    documentOverflowVisits: report.results.filter((result) => Number(result.probe?.horizontalOverflow) > 1).length,
    coverage: report.coverage,
    topDefectTypes: Object.entries(report.countsByType).sort((a, b) => b[1] - a[1]).slice(0, 10),
  };
  writeFileSync(REPORT_PATH, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  writeFileSync(SUMMARY_PATH, `${JSON.stringify(summary, null, 2)}\n`, "utf8");
  writeRegister(report);
  console.log(`Rebuilt report: ${report.defects.length} rows, ${correctedAuthRedirects} auth-redirect false positives corrected`);
}

if (args.includes("--rebuild-only")) rebuildFromReport();
else await run();
