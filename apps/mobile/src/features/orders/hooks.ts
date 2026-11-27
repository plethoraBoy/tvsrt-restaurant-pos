/** TanStack Query hooks for the new Orders history screen. */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { posApi } from "@/lib/api/client";
import {
  fetchOrders,
  ordersKeys,
  postRefund,
  type OrderHistoryFilters,
  type RefundRequest,
} from "@/lib/api/orders";
import { ORDER_STATUSES } from "@/features/orders/status";
import { useAccess } from "@/providers/AccessProvider";
import { useSessionStore } from "@/store/session";
import { REFUND_PERMISSION } from "@/features/settings/screenAccess";

export function usePosOrders(filters: Pick<OrderHistoryFilters, "status" | "search">) {
  const authenticated = useSessionStore((state) => state.authenticated);
  return useQuery({
    queryKey: ordersKeys.list(filters),
    queryFn: ({ signal }) => fetchOrders(posApi, { ...filters, signal }),
    enabled: authenticated,
    staleTime: 15_000,
    refetchOnWindowFocus: true,
  });
}

export function useRefundOrder() {
  const queryClient = useQueryClient();
  const { can } = useAccess();
  return useMutation({
    mutationFn: (input: RefundRequest) => {
      if (!can(REFUND_PERMISSION)) throw new Error("You don't have permission to issue refunds.");
      return postRefund(input);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ordersKeys.all });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      void queryClient.invalidateQueries({ queryKey: ["pos", "reports"] });
    },
  });
}

export const ORDER_FILTERS: readonly { key: string; label: string }[] = [
  { key: "ALL", label: "All" },
  ...ORDER_STATUSES.map((status) => ({ key: status, label: statusLabel(status) })),
];

export function statusLabel(status: string): string {
  const labels: Record<string, string> = {
    PENDING: "Pending",
    ACCEPTED: "Accepted",
    PREPARING: "Preparing",
    READY: "Ready",
    SERVED: "Served",
    COMPLETED: "Completed",
    CANCELLED: "Cancelled",
    REFUNDED: "Refunded",
  };
  return labels[status] ?? status.charAt(0) + status.slice(1).toLowerCase();
}

export function statusTone(status: string): "success" | "warning" | "danger" | "info" | "neutral" {
  if (status === "COMPLETED" || status === "SERVED" || status === "REFUNDED") return "success";
  if (status === "PENDING" || status === "ACCEPTED" || status === "PREPARING") return "warning";
  if (status === "CANCELLED") return "danger";
  if (status === "READY") return "info";
  return "neutral";
}
