import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { afterEach, describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const policy = require("../scripts/shadowRootPolicy.cjs") as {
  SHADOW_PREFIX: string;
  SENTINEL_NAME: string;
  createOwnedShadowRoot: (args: { tmpRoot?: string; repoRoot: string; name?: string }) => string;
  isOwnedShadowRoot: (
    root: string | null,
    args: { tmpRoot?: string; repoRoot: string; activeRoot: string | null },
  ) => boolean;
};

const created: string[] = [];
let tmpRoot: string;

function makeTmpRoot(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "skyview-policy-test-"));
  created.push(root);
  return root;
}

afterEach(() => {
  for (const root of created.splice(0)) fs.rmSync(root, { recursive: true, force: true });
});

describe("APK build-root ownership", () => {
  it("accepts only the root created by this process", () => {
    tmpRoot = makeTmpRoot();
    const repoRoot = path.join(tmpRoot, "repo");
    const root = policy.createOwnedShadowRoot({ tmpRoot, repoRoot });
    created.push(root);

    expect(path.basename(root).startsWith(policy.SHADOW_PREFIX)).toBe(true);
    expect(
      policy.isOwnedShadowRoot(root, { tmpRoot, repoRoot, activeRoot: root }),
    ).toBe(true);
    expect(
      policy.isOwnedShadowRoot(root, { tmpRoot, repoRoot, activeRoot: null }),
    ).toBe(false);
    expect(
      policy.isOwnedShadowRoot(null, { tmpRoot, repoRoot, activeRoot: root }),
    ).toBe(false);
  });

  it("accepts an explicitly named root created by this process", () => {
    tmpRoot = makeTmpRoot();
    const repoRoot = path.join(tmpRoot, "repo");
    const previousName = process.env.MOBILE_APK_SHADOW_NAME;
    process.env.MOBILE_APK_SHADOW_NAME = "build";
    try {
      const root = policy.createOwnedShadowRoot({ tmpRoot, repoRoot, name: "build" });
      created.push(root);
      expect(path.basename(root)).toBe("build");
      expect(policy.isOwnedShadowRoot(root, { tmpRoot, repoRoot, activeRoot: root })).toBe(true);
    } finally {
      if (previousName === undefined) delete process.env.MOBILE_APK_SHADOW_NAME;
      else process.env.MOBILE_APK_SHADOW_NAME = previousName;
    }
  });

  it("refuses roots outside the temp directory", () => {
    tmpRoot = makeTmpRoot();
    const otherRoot = makeTmpRoot();
    const repoRoot = path.join(tmpRoot, "repo");
    const planted = path.join(otherRoot, `${policy.SHADOW_PREFIX}planted`);
    fs.mkdirSync(planted);
    fs.writeFileSync(path.join(planted, policy.SENTINEL_NAME), repoRoot, "utf8");

    expect(
      policy.isOwnedShadowRoot(planted, { tmpRoot, repoRoot, activeRoot: planted }),
    ).toBe(false);
  });

  it("refuses missing, altered, or unprefixed sentinels", () => {
    tmpRoot = makeTmpRoot();
    const repoRoot = path.join(tmpRoot, "repo");
    const root = policy.createOwnedShadowRoot({ tmpRoot, repoRoot });
    created.push(root);

    fs.rmSync(path.join(root, policy.SENTINEL_NAME));
    expect(
      policy.isOwnedShadowRoot(root, { tmpRoot, repoRoot, activeRoot: root }),
    ).toBe(false);

    fs.writeFileSync(path.join(root, policy.SENTINEL_NAME), "someone-else", "utf8");
    expect(
      policy.isOwnedShadowRoot(root, { tmpRoot, repoRoot, activeRoot: root }),
    ).toBe(false);

    const unprefixed = path.join(tmpRoot, "not-a-shadow-root");
    fs.mkdirSync(unprefixed);
    created.push(unprefixed);
    fs.writeFileSync(path.join(unprefixed, policy.SENTINEL_NAME), repoRoot, "utf8");
    expect(
      policy.isOwnedShadowRoot(unprefixed, { tmpRoot, repoRoot, activeRoot: unprefixed }),
    ).toBe(false);
  });
});
