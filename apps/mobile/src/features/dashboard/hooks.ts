/** Dashboard data hooks composed only from existing report and kitchen queries. */

import { useDashboard, useKitchenTickets } from "@/hooks/useApiQueries";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { usePosSales } from "@/features/reports/hooks";

/**
 * `useDashboard` reads the existing GET /reports/dashboard payload (KPIs,
 * low stock, recent orders); `usePosSales` reads GET /reports/sales for the
 * compact bar chart. Both endpoints already support `from`/`to`/`branchId`,
 * but this screen intentionally shows "today" only — no new filter UI.
 */
export function useDashboardScreenData() {
  const overview = useDashboard();
  const sales = usePosSales();
  const kitchen = useKitchenTickets();
  const online = useOnlineStatus();
  return { overview, sales, kitchen, online };
}
