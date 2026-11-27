/** TanStack Query hooks for the new Reports screen. */

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { posApi } from "@/lib/api/client";
import {
  fetchDashboardReport,
  fetchSalesReport,
  REPORTS_STALE_TIME,
  reportsKeys,
} from "@/lib/api/reports";
import { PERMISSIONS } from "@restaurant-pos/shared";
import { useAccess } from "@/providers/AccessProvider";
import { useSessionStore } from "@/store/session";
import { todayRange } from "./period";

export function usePosDashboard() {
  const { can } = useAccess();
  const authenticated = useSessionStore((state) => state.authenticated);
  const filters = useMemo(() => todayRange(), []);
  return useQuery({
    queryKey: reportsKeys.dashboard(filters),
    queryFn: ({ signal }) => fetchDashboardReport(posApi, { ...filters, signal }),
    enabled: authenticated && can(PERMISSIONS.dashboard.view),
    staleTime: REPORTS_STALE_TIME,
    refetchOnWindowFocus: true,
  });
}

export function usePosSales() {
  const { can } = useAccess();
  const authenticated = useSessionStore((state) => state.authenticated);
  const filters = useMemo(() => todayRange(), []);
  return useQuery({
    queryKey: reportsKeys.sales(filters),
    queryFn: ({ signal }) => fetchSalesReport(posApi, { ...filters, signal }),
    enabled: authenticated && can(PERMISSIONS.reports.view),
    staleTime: REPORTS_STALE_TIME,
    refetchOnWindowFocus: true,
  });
}
