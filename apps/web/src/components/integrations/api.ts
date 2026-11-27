import api from "@/lib/api";
import type {
  ConnectionPayload,
  IntegrationConnection,
  IntegrationLog,
  IntegrationStatus,
} from "./types";

export const INTEGRATION_KEYS = {
  connections: ["integrations", "connections"] as const,
  status: ["integrations", "status"] as const,
  logs: ["integrations", "logs"] as const,
};

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

export async function listConnections(): Promise<IntegrationConnection[]> {
  return asArray<IntegrationConnection>(
    (await api.get<IntegrationConnection[]>("/integrations/connections")).data,
  );
}

export async function createConnection(payload: ConnectionPayload): Promise<IntegrationConnection> {
  return (await api.post<IntegrationConnection>("/integrations/connections", payload)).data;
}

export async function updateConnection(
  id: string,
  payload: Partial<ConnectionPayload>,
): Promise<IntegrationConnection> {
  return (
    await api.put<IntegrationConnection>(`/integrations/connections/${encodeURIComponent(id)}`, payload)
  ).data;
}

export async function deleteConnection(id: string): Promise<void> {
  await api.delete(`/integrations/connections/${encodeURIComponent(id)}`);
}

export async function syncConnection(id: string): Promise<IntegrationConnection> {
  return (
    await api.post<IntegrationConnection>(`/integrations/connections/${encodeURIComponent(id)}/sync`)
  ).data;
}

export async function getIntegrationStatus(): Promise<IntegrationStatus> {
  return (await api.get<IntegrationStatus>("/integrations/status")).data;
}

export async function listIntegrationLogs(): Promise<IntegrationLog[]> {
  return asArray<IntegrationLog>((await api.get<IntegrationLog[]>("/integrations/logs")).data);
}
