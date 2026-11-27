/** Pure login-form helpers so validation and error states are unit-testable. */

export interface CredentialFields {
  identifier: string;
  password: string;
}

export type CredentialFieldErrors = Partial<Record<keyof CredentialFields, "required">>;

export function validateCredentials(fields: CredentialFields): CredentialFieldErrors {
  const errors: CredentialFieldErrors = {};
  if (!fields.identifier.trim()) errors.identifier = "required";
  if (!fields.password) errors.password = "required";
  return errors;
}

export type AuthErrorKind = "invalid" | "network" | "timeout" | "storage" | "server";

function errorRecord(error: unknown): Record<string, unknown> | null {
  return typeof error === "object" && error !== null ? (error as Record<string, unknown>) : null;
}

export function authErrorKind(error: unknown): AuthErrorKind {
  const record = errorRecord(error);
  const message = typeof record?.message === "string" ? record.message : "";
  const code = typeof record?.code === "string" ? record.code : "";
  const status = typeof record?.status === "number" ? record.status : undefined;

  if (message === "auth.storageUnavailable") return "storage";
  if (code === "TIMEOUT") return "timeout";
  if (status === 0 || code === "NETWORK_ERROR") return "network";
  if (status === 401) return "invalid";
  return "server";
}

export const AUTH_ERROR_MESSAGE_KEYS: Record<AuthErrorKind, string> = {
  invalid: "auth.invalid",
  network: "auth.backendUnreachable",
  timeout: "auth.serverError",
  storage: "auth.storageUnavailable",
  server: "auth.serverError",
};
