"use client";

import { useQuery } from "@tanstack/react-query";
import {
  AUTOMATION_KEYS,
  listApprovals,
  listRules,
  listScheduledTasks,
  listWorkflowRuns,
} from "./api";

export function useRules(enabled: boolean) {
  return useQuery({
    queryKey: AUTOMATION_KEYS.rules,
    queryFn: listRules,
    enabled,
  });
}

export function useApprovals(enabled: boolean) {
  return useQuery({
    queryKey: AUTOMATION_KEYS.approvals,
    queryFn: listApprovals,
    enabled,
  });
}

export function useScheduledTasks(enabled: boolean) {
  return useQuery({
    queryKey: AUTOMATION_KEYS.tasks,
    queryFn: listScheduledTasks,
    enabled,
  });
}

export function useWorkflowRuns(enabled: boolean, status?: string) {
  return useQuery({
    queryKey: [...AUTOMATION_KEYS.runs, status ?? "all"],
    queryFn: () => listWorkflowRuns(status),
    enabled,
  });
}
