import type { LoginInput } from "@restaurant-pos/validation";

export interface LoginResponseUser {
  id: string;
  email: string;
  name: string;
  role?: string;
  roleId?: string;
  permissions?: string[];
  branchId?: string | null;
  branchName?: string | null;
}

export function buildLoginRequest(values: LoginInput) {
  return {
    identifier: values.identifier || values.email || "",
    password: values.password,
  };
}

export function readLoginSession(
  data: unknown,
): { token: string; user: LoginResponseUser } | null {
  if (!data || typeof data !== "object") return null;
  const response = data as Record<string, unknown>;
  const token =
    typeof response.access_token === "string"
      ? response.access_token
      : typeof response.accessToken === "string"
        ? response.accessToken
        : null;
  const rawUser = response.user;
  if (!token || !rawUser || typeof rawUser !== "object") return null;

  const user = rawUser as LoginResponseUser;
  if (typeof user.id !== "string" || typeof user.email !== "string") return null;
  return { token, user };
}
