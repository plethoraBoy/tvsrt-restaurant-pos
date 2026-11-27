"use client";

import { useCallback, useMemo } from "react";
import { hasPermission, isSuperAdminRole, permissionsForRole } from "@restaurant-pos/shared";
import { useAuthStore } from "@/store/authStore";

/**
 * Client-side view/action gating. This is UX only: the Nest @Permissions
 * guards remain the authoritative security boundary.
 */
export function usePermissions() {
  const user = useAuthStore((state) => state.user);
  const storedPermissions = user?.permissions;

  const permissions = useMemo(() => {
    if (storedPermissions) return storedPermissions;
    // Graceful fallback for users with a pre-RBAC localStorage record until
    // /auth/me refreshes their effective permission list.
    return permissionsForRole(user?.role ?? "");
  }, [storedPermissions, user?.role]);

  const isSuperAdmin = useMemo(() => isSuperAdminRole(user?.role), [user?.role]);

  const can = useCallback(
    (permission?: string | null) => {
      if (!permission) return true;
      if (permission === "superadmin") return isSuperAdmin;
      return isSuperAdmin || hasPermission(permissions, permission);
    },
    [permissions, isSuperAdmin],
  );

  return { can, isSuperAdmin, permissions, user };
}
