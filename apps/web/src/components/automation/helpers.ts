import { SAFE_WORKFLOW_ACTIONS } from "./types";
import type {
  SafeWorkflowAction,
  ScheduledTask,
  WorkflowApproval,
  WorkflowRun,
  WorkflowRule,
  WorkflowTrigger,
} from "./types";

export function text(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

export function jsonText(value: unknown): string {
  if (value === null || value === undefined) return "—";
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

export function formatTimestamp(value: string | null | undefined, locale: string): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return text(value);
  try {
    return new Intl.DateTimeFormat(locale, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(date);
  } catch {
    return date.toISOString();
  }
}

export function toDateTimeLocal(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

export function fromDateTimeLocal(value: string): string {
  if (!value) return new Date().toISOString();
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function parseConditions(value: string): { ok: true; value: unknown } | { ok: false } {
  try {
    const parsed: unknown = JSON.parse(value);
    if (!isRecord(parsed) && !Array.isArray(parsed)) return { ok: false };
    return { ok: true, value: parsed };
  } catch {
    return { ok: false };
  }
}

function actionType(value: unknown): string | undefined {
  if (typeof value === "string") return value;
  if (isRecord(value) && typeof value.type === "string") return value.type;
  return undefined;
}

export function parseActions(value: string): { ok: true; value: unknown[] } | { ok: false } {
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return { ok: false };
    if (
      parsed.some(
        (entry) =>
          !SAFE_WORKFLOW_ACTIONS.includes(actionType(entry) as SafeWorkflowAction),
      )
    ) {
      return { ok: false };
    }
    return { ok: true, value: parsed };
  } catch {
    return { ok: false };
  }
}

function haystack(record: object, fields: string[]): string {
  const values = record as Record<string, unknown>;
  return fields
    .map((field) => text(values[field]))
    .join(" ")
    .toLowerCase();
}

export function filterRules(
  rules: readonly WorkflowRule[],
  search: string,
  trigger: string,
): WorkflowRule[] {
  const term = search.trim().toLowerCase();
  return rules.filter((rule) => {
    if (trigger && trigger !== "all" && rule.trigger !== trigger) return false;
    if (!term) return true;
    return haystack(rule, ["name", "description", "trigger", "id"]).includes(term);
  });
}

export function filterApprovals(
  approvals: readonly WorkflowApproval[],
  search: string,
  status: string,
): WorkflowApproval[] {
  const term = search.trim().toLowerCase();
  return approvals.filter((approval) => {
    const resolved = String(approval.status ?? approval.decision ?? "PENDING");
    if (status && status !== "all" && resolved.toLowerCase() !== status.toLowerCase()) return false;
    if (!term) return true;
    return haystack(approval, ["id", "title", "reason", "requestedBy", "actorId", "ruleId"]).includes(
      term,
    );
  });
}

export function filterTasks(
  tasks: readonly ScheduledTask[],
  search: string,
  enabled: string,
): ScheduledTask[] {
  const term = search.trim().toLowerCase();
  return tasks.filter((task) => {
    if (enabled === "enabled" && !task.enabled) return false;
    if (enabled === "disabled" && task.enabled) return false;
    if (!term) return true;
    return haystack(task, ["name", "ruleId", "cadence", "id"]).includes(term);
  });
}

export function filterRuns(
  runs: readonly WorkflowRun[],
  search: string,
  status: string,
  ruleId = "all",
): WorkflowRun[] {
  const term = search.trim().toLowerCase();
  return runs.filter((run) => {
    if (status && status !== "all" && run.status.toLowerCase() !== status.toLowerCase()) return false;
    if (ruleId && ruleId !== "all" && run.ruleId !== ruleId) return false;
    if (!term) return true;
    return haystack(run, ["id", "ruleId", "status", "error"]).includes(term);
  });
}

export function approvalStatus(approval: WorkflowApproval): string {
  return String(approval.status ?? approval.decision ?? "PENDING");
}

export function approvalTitle(approval: WorkflowApproval): string {
  return text(approval.title ?? approval.reason ?? approval.id);
}

export function approvalRequester(approval: WorkflowApproval): string {
  return text(approval.requestedBy ?? approval.actorId ?? null);
}

export function triggerRows(rules: readonly WorkflowRule[], triggers: readonly WorkflowTrigger[]) {
  return triggers.map((trigger) => {
    const matching = rules.filter((rule) => rule.trigger === trigger);
    return {
      id: trigger,
      trigger,
      ruleCount: matching.length,
      enabledCount: matching.filter((rule) => rule.enabled).length,
      lastUpdated: matching.reduce<string | null>(
        (latest, rule) => (!latest || rule.updatedAt > latest ? rule.updatedAt : latest),
        null,
      ),
    };
  });
}

export function filterTriggerRows(
  rows: ReturnType<typeof triggerRows>,
  search: string,
  coverage: string,
) {
  const term = search.trim().toLowerCase();
  return rows.filter((row) => {
    if (coverage === "active" && row.ruleCount === 0) return false;
    if (coverage === "empty" && row.ruleCount > 0) return false;
    if (!term) return true;
    return row.trigger.toLowerCase().includes(term) || String(row.ruleCount).includes(term);
  });
}
