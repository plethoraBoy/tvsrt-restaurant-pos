/** Wire shapes for the automation endpoints documented in docs/API_CONTRACTS.md. */

export const WORKFLOW_TRIGGERS = [
  "LOW_STOCK",
  "EXPIRY_SOON",
  "KITCHEN_DELAY",
  "DRAFT_SYNC",
] as const;

export const SAFE_WORKFLOW_ACTIONS = ["AUDIT_EVENT", "RETRY_FAILED_JOB"] as const;

export type WorkflowTrigger = (typeof WORKFLOW_TRIGGERS)[number];
export type SafeWorkflowAction = (typeof SAFE_WORKFLOW_ACTIONS)[number];

export interface WorkflowRule {
  id: string;
  name: string;
  description?: string | null;
  trigger: WorkflowTrigger;
  conditions: unknown;
  actions: unknown;
  enabled: boolean;
  branchId?: string | null;
  createdById?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WorkflowRun {
  id: string;
  ruleId: string;
  status: string;
  matched: boolean;
  details: unknown;
  error?: string | null;
  actorId?: string | null;
  createdAt: string;
  finishedAt?: string | null;
}

export interface WorkflowApproval {
  id: string;
  title?: string | null;
  reason?: string | null;
  status?: string | null;
  decision?: string | null;
  requestedBy?: string | null;
  actorId?: string | null;
  ruleId?: string | null;
  comment?: string | null;
  createdAt: string;
  [key: string]: unknown;
}

export interface ScheduledTask {
  id: string;
  name: string;
  ruleId: string;
  cadence: string;
  nextRunAt: string;
  enabled: boolean;
  lastRunAt?: string | null;
  lastStatus?: string | null;
}

export type ApprovalDecision = "APPROVE" | "REJECT";

export interface WorkflowRulePayload {
  name: string;
  description: string;
  trigger: WorkflowTrigger;
  conditions: unknown;
  actions: unknown[];
  enabled: boolean;
}

export interface ScheduledTaskPayload {
  name: string;
  ruleId: string;
  cadence: string;
  nextRunAt: string;
  enabled: boolean;
}
