import api from "@/lib/api";
import type {
  ApprovalDecision,
  ScheduledTask,
  ScheduledTaskPayload,
  WorkflowApproval,
  WorkflowRule,
  WorkflowRulePayload,
  WorkflowRun,
} from "./types";

export const AUTOMATION_KEYS = {
  rules: ["automation", "rules"] as const,
  approvals: ["automation", "approvals"] as const,
  tasks: ["automation", "scheduled-tasks"] as const,
  runs: ["automation", "runs"] as const,
};

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

export async function listRules(): Promise<WorkflowRule[]> {
  return asArray<WorkflowRule>((await api.get<WorkflowRule[]>("/automation/rules")).data);
}

export async function createRule(payload: WorkflowRulePayload): Promise<WorkflowRule> {
  return (await api.post<WorkflowRule>("/automation/rules", payload)).data;
}

export async function updateRule(
  id: string,
  payload: Partial<WorkflowRulePayload>,
): Promise<WorkflowRule> {
  return (await api.put<WorkflowRule>(`/automation/rules/${encodeURIComponent(id)}`, payload)).data;
}

export async function deleteRule(id: string): Promise<void> {
  await api.delete(`/automation/rules/${encodeURIComponent(id)}`);
}

export async function runRule(id: string): Promise<WorkflowRun> {
  return (await api.post<WorkflowRun>(`/automation/rules/${encodeURIComponent(id)}/run`)).data;
}

export async function listApprovals(): Promise<WorkflowApproval[]> {
  return asArray<WorkflowApproval>((await api.get<WorkflowApproval[]>("/automation/approvals")).data);
}

export async function createApproval(payload: Record<string, unknown>): Promise<WorkflowApproval> {
  return (await api.post<WorkflowApproval>("/automation/approvals", payload)).data;
}

export async function decideApproval(
  id: string,
  decision: ApprovalDecision,
  comment?: string,
): Promise<WorkflowApproval> {
  return (
    await api.post<WorkflowApproval>(`/automation/approvals/${encodeURIComponent(id)}/decide`, {
      decision,
      ...(comment?.trim() ? { comment: comment.trim() } : {}),
    })
  ).data;
}

export async function listScheduledTasks(): Promise<ScheduledTask[]> {
  return asArray<ScheduledTask>((await api.get<ScheduledTask[]>("/automation/scheduled-tasks")).data);
}

export async function createScheduledTask(payload: ScheduledTaskPayload): Promise<ScheduledTask> {
  return (await api.post<ScheduledTask>("/automation/scheduled-tasks", payload)).data;
}

export async function updateScheduledTask(
  id: string,
  payload: Partial<ScheduledTaskPayload>,
): Promise<ScheduledTask> {
  return (
    await api.put<ScheduledTask>(`/automation/scheduled-tasks/${encodeURIComponent(id)}`, payload)
  ).data;
}

export async function deleteScheduledTask(id: string): Promise<void> {
  await api.delete(`/automation/scheduled-tasks/${encodeURIComponent(id)}`);
}

export async function runScheduledTask(id: string): Promise<WorkflowRun> {
  return (await api.post<WorkflowRun>(`/automation/scheduled-tasks/${encodeURIComponent(id)}/run`))
    .data;
}

export async function listWorkflowRuns(status?: string): Promise<WorkflowRun[]> {
  return asArray<WorkflowRun>(
    (
      await api.get<WorkflowRun[]>("/automation/runs", {
        params: status && status !== "all" ? { status } : undefined,
      })
    ).data,
  );
}

export async function retryWorkflowRun(id: string): Promise<WorkflowRun> {
  return (await api.post<WorkflowRun>(`/automation/runs/${encodeURIComponent(id)}/retry`)).data;
}
