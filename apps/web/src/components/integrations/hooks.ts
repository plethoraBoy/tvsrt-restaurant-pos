"use client";

import { useQuery } from "@tanstack/react-query";
import {
  INTEGRATION_KEYS,
  getIntegrationStatus,
  listConnections,
  listIntegrationLogs,
} from "./api";

export function useConnections(enabled: boolean) {
  return useQuery({
    queryKey: INTEGRATION_KEYS.connections,
    queryFn: listConnections,
    enabled,
  });
}

export function useIntegrationStatus(enabled: boolean) {
  return useQuery({
    queryKey: INTEGRATION_KEYS.status,
    queryFn: getIntegrationStatus,
    enabled,
  });
}

export function useIntegrationLogs(enabled: boolean) {
  return useQuery({
    queryKey: INTEGRATION_KEYS.logs,
    queryFn: listIntegrationLogs,
    enabled,
  });
}
