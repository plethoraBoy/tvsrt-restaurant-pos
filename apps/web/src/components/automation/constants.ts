import type { WorkflowTrigger } from "./types";

export const AUTOMATION_TABS = [
  "dashboard",
  "builder",
  "approvals",
  "scheduled-tasks",
  "rules",
  "triggers",
  "execution-history",
  "failed-jobs",
] as const;

export type AutomationTab = (typeof AUTOMATION_TABS)[number];

export const AUTOMATION_TAB_LABELS: Record<AutomationTab, string> = {
  dashboard: "Dashboard",
  builder: "Builder",
  approvals: "Approvals",
  "scheduled-tasks": "Scheduled tasks",
  rules: "Rules",
  triggers: "Triggers",
  "execution-history": "Execution history",
  "failed-jobs": "Failed jobs",
};

/**
 * Literal English copy for strings that do not exist in the shared catalog yet.
 * The lead owns locale JSON; these keys are reported for a later i18n pass.
 */
export const AUTOMATION_LABELS = {
  title: "Automation & workflows",
  subtitle: "Design, schedule and audit tenant-scoped workflow rules.",
  rules: "Rules",
  pendingApprovals: "Pending approvals",
  scheduledTasks: "Scheduled tasks",
  failedRuns: "Failed runs",
  recentActivity: "Recent workflow activity",
  live: "Live",
  open: "Open",
  newRule: "New rule",
  editRule: "Edit rule",
  ruleName: "Rule name",
  actionsColumn: "Actions",
  trigger: "Trigger",
  conditions: "Conditions (JSON)",
  conditionsHelp: "JSON object or array read by the workflow engine. No sample records are injected.",
  actions: "Actions (JSON)",
  actionsHelp:
    "Only AUDIT_EVENT and RETRY_FAILED_JOB actions are accepted. Quick-add inserts a typed action.",
  addAction: "Add {action}",
  description: "Description",
  enabled: "Enabled",
  savedRules: "Saved rules",
  load: "Load",
  runNow: "Run now",
  executed: "Workflow executed",
  matched: "Matched: {count}",
  matchedLabel: "Matched",
  noMatch: "No records matched",
  ruleDeleted: "Rule deleted",
  ruleSaved: "Rule saved",
  invalidJson: "Enter valid JSON before saving.",
  invalidConditions: "Conditions must be a JSON object or array.",
  invalidActions: "Actions must be an array of supported action types.",
  nameRequired: "A rule name is required.",
  approvalRequests: "Approval requests",
  newRequest: "New request",
  requestDetails: "Request details (JSON)",
  requestDetailsHelp: "Metadata sent to the approval service. Secrets are never accepted here.",
  requestCreated: "Approval request created",
  approve: "Approve",
  reject: "Reject",
  rejectApproval: "Reject approval request?",
  approvalDecided: "Approval decision recorded",
  comment: "Comment",
  requestId: "Request",
  requestedBy: "Requested by",
  decision: "Decision",
  schedule: "Scheduled tasks",
  newTask: "New task",
  editTask: "Edit task",
  cadence: "Cadence",
  nextRun: "Next run",
  lastRun: "Last run",
  lastStatus: "Last status",
  taskSaved: "Scheduled task saved",
  taskDeleted: "Scheduled task deleted",
  viewRules: "View rules",
  withRules: "With rules",
  empty: "No rules use this trigger",
  ruleCount: "Rules",
  enabledCount: "Enabled",
  lastUpdated: "Last updated",
  executionHistory: "Workflow execution history",
  failedJobs: "Failed workflow jobs",
  runId: "Run ID",
  rule: "Rule",
  status: "Status",
  details: "Details",
  finishedAt: "Finished",
  retry: "Retry failed run",
  retryQueued: "Failed run retried",
  deleteRule: "Delete rule",
  deleteTask: "Delete scheduled task",
  confirmRuleDelete: "Delete workflow rule?",
  confirmTaskDelete: "Delete scheduled task?",
  refresh: "Refresh",
  allTriggers: "All triggers",
  allStatuses: "All statuses",
} as const;

export const TRIGGER_LABELS: Record<WorkflowTrigger, string> = {
  LOW_STOCK: "Low stock",
  EXPIRY_SOON: "Expiry soon",
  KITCHEN_DELAY: "Kitchen delay",
  DRAFT_SYNC: "Draft sync",
};

export function interpolate(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match,
  );
}
