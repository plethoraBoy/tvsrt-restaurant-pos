import { describe, expect, it, vi } from "vitest";
import {
  ENTERPRISE_REPORT_KEYS,
  ENTERPRISE_RESOURCE_KEYS,
  ENTERPRISE_SYSTEM_KEYS,
} from "@restaurant-pos/shared";
import { EnterpriseReportWorkspace } from "@/components/enterprise/EnterpriseReportWorkspace";
import { EnterpriseResourceWorkspace } from "@/components/enterprise/EnterpriseResourceWorkspace";
import { EnterpriseSystemWorkspace } from "@/components/enterprise/EnterpriseSystemWorkspace";

const notFound = vi.hoisted(() => vi.fn(() => {
  throw new Error("NOT_FOUND");
}));

vi.mock("next/navigation", () => ({ notFound }));

import EnterpriseWorkspacePage, { generateStaticParams } from "@/app/[locale]/(app)/enterprise/[key]/page";

describe("enterprise dynamic route", () => {
  it("generates params from every resource, report and system descriptor key", () => {
    const keys = generateStaticParams().map((entry) => entry.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        ...ENTERPRISE_RESOURCE_KEYS,
        ...ENTERPRISE_REPORT_KEYS,
        ...ENTERPRISE_SYSTEM_KEYS,
      ]),
    );
    expect(keys).toHaveLength(
      ENTERPRISE_RESOURCE_KEYS.length + ENTERPRISE_REPORT_KEYS.length + ENTERPRISE_SYSTEM_KEYS.length,
    );
  });

  it("dispatches each surface to its own workspace", async () => {
    const resource = await EnterpriseWorkspacePage({
      params: Promise.resolve({ key: "waitlistManagement" }),
    });
    const report = await EnterpriseWorkspacePage({ params: Promise.resolve({ key: "branchPerformance" }) });
    const system = await EnterpriseWorkspacePage({ params: Promise.resolve({ key: "systemHealth" }) });
    const kebab = await EnterpriseWorkspacePage({
      params: Promise.resolve({ key: "waitlist-management" }),
    });

    expect(resource.type).toBe(EnterpriseResourceWorkspace);
    expect(report.type).toBe(EnterpriseReportWorkspace);
    expect(system.type).toBe(EnterpriseSystemWorkspace);
    expect(kebab.type).toBe(EnterpriseResourceWorkspace);
  });

  it("rejects unknown keys and non-workspace surfaces", async () => {
    notFound.mockClear();
    await expect(
      EnterpriseWorkspacePage({ params: Promise.resolve({ key: "doesNotExist" }) }),
    ).rejects.toThrow("NOT_FOUND");
    await expect(
      EnterpriseWorkspacePage({ params: Promise.resolve({ key: "posTerminal" }) }),
    ).rejects.toThrow("NOT_FOUND");
    expect(notFound).toHaveBeenCalledTimes(2);
  });
});
