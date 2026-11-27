import { describe, expect, it } from "vitest";
import {
  filterApprovals,
  filterRules,
  filterRuns,
  filterTasks,
  parseActions,
  parseConditions,
  triggerRows,
} from "@/components/automation/helpers";
import type {
  ScheduledTask,
  WorkflowApproval,
  WorkflowRule,
  WorkflowRun,
} from "@/components/automation/types";

const rule = (overrides: Partial<WorkflowRule> = {}): WorkflowRule => ({
  id: "rule-1",
  name: "Low stock guard",
  description: "Watches pantry stock",
  trigger: "LOW_STOCK",
  conditions: { threshold: 5 },
  actions: [{ type: "AUDIT_EVENT" }],
  enabled: true,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-02T00:00:00.000Z",
  ...overrides,
});

describe("automation helpers", () => {
  it("parses only object/array conditions and safe actions", () => {
    expect(parseConditions('{"sku":"milk"}')).toEqual({ ok: true, value: { sku: "milk" } });
    expect(parseConditions("[]")).toEqual({ ok: true, value: [] });
    expect(parseConditions('"text"').ok).toBe(false);
    expect(parseConditions("not json").ok).toBe(false);

    const actions = '[{"type":"AUDIT_EVENT"},{"type":"RETRY_FAILED_JOB"}]';
    expect(parseActions(actions).ok).toBe(true);
    expect(parseActions('["AUDIT_EVENT"]').ok).toBe(true);
    expect(parseActions('[{"type":"SEND_EMAIL"}]').ok).toBe(false);
    expect(parseActions("{}").ok).toBe(false);
  });

  it("filters rules by trigger and search using backend record fields", () => {
    const rules = [
      rule(),
      rule({
        id: "rule-2",
        name: "Expiry watch",
        trigger: "EXPIRY_SOON",
        enabled: false,
        description: null,
      }),
    ];
    expect(filterRules(rules, "expiry", "all").map((entry) => entry.id)).toEqual(["rule-2"]);
    expect(filterRules(rules, "", "LOW_STOCK").map((entry) => entry.id)).toEqual(["rule-1"]);
    expect(filterRules(rules, "missing", "all")).toEqual([]);
  });

  it("derives trigger rows from real rules only", () => {
    const rows = triggerRows(
      [rule(), rule({ id: "rule-2", trigger: "LOW_STOCK", enabled: false })],
      ["LOW_STOCK", "EXPIRY_SOON"],
    );
    expect(rows[0]).toMatchObject({ trigger: "LOW_STOCK", ruleCount: 2, enabledCount: 1 });
    expect(rows[1]).toMatchObject({ trigger: "EXPIRY_SOON", ruleCount: 0, enabledCount: 0 });
  });

  it("filters runs, approvals and scheduled tasks", () => {
    const runs: WorkflowRun[] = [
      {
        id: "run-1",
        ruleId: "rule-1",
        status: "SUCCESS",
        matched: true,
        details: {},
        createdAt: "2026-01-01T00:00:00.000Z",
      },
      {
        id: "run-2",
        ruleId: "rule-2",
        status: "FAILED",
        matched: false,
        error: "timeout",
        details: null,
        createdAt: "2026-01-02T00:00:00.000Z",
      },
    ];
    expect(filterRuns(runs, "", "FAILED").map((entry) => entry.id)).toEqual(["run-2"]);
    expect(filterRuns(runs, "", "all", "rule-1").map((entry) => entry.id)).toEqual(["run-1"]);
    expect(filterRuns(runs, "timeout", "all").map((entry) => entry.id)).toEqual(["run-2"]);

    const approvals: WorkflowApproval[] = [
      { id: "appr-1", title: "Stock change", status: "PENDING", createdAt: "2026-01-01T00:00:00.000Z" },
      { id: "appr-2", title: "Menu change", status: "APPROVED", createdAt: "2026-01-01T00:00:00.000Z" },
    ];
    expect(filterApprovals(approvals, "", "pending").map((entry) => entry.id)).toEqual(["appr-1"]);
    expect(filterApprovals(approvals, "menu", "all").map((entry) => entry.id)).toEqual(["appr-2"]);

    const tasks: ScheduledTask[] = [
      {
        id: "task-1",
        name: "Nightly sync",
        ruleId: "rule-1",
        cadence: "0 0 * * *",
        nextRunAt: "2026-01-03T00:00:00.000Z",
        enabled: true,
      },
      {
        id: "task-2",
        name: "Weekly audit",
        ruleId: "rule-2",
        cadence: "weekly",
        nextRunAt: "2026-01-04T00:00:00.000Z",
        enabled: false,
      },
    ];
    expect(filterTasks(tasks, "audit", "all").map((entry) => entry.id)).toEqual(["task-2"]);
    expect(filterTasks(tasks, "", "disabled").map((entry) => entry.id)).toEqual(["task-2"]);
  });
});
