/** Source: apps/web/src/app/[locale]/(app)/inventory/page.tsx and packages/validation/src/index.ts. */

import { createOfflineOperation } from "@restaurant-pos/business-logic";
import { API_ROUTES } from "@restaurant-pos/configuration";
import { PERMISSIONS } from "@restaurant-pos/shared";
import { stockAdjustmentSchema } from "@restaurant-pos/validation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { ACTION_PERMISSIONS } from "@/lib/access";
import { posApi, posRequest } from "@/lib/api/client";
import { resolveRequestBranchId } from "@/lib/branchScope";
import { resolveLocalizedError, translateKnownMessage } from "@/lib/messages";
import { classifySyncFailure } from "@/lib/syncErrors";
import { useAccess } from "@/providers/AccessProvider";
import { useAuth } from "@/providers/AuthProvider";
import { useLocale } from "@/providers/LocaleProvider";
import { useBranches } from "@/hooks/useApiQueries";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { useIngredientStock } from "@/features/products/hooks";
import { stockKeys } from "@/features/products/stock";
import { useSessionStore } from "@/store/session";
import { useNotificationStore } from "@/stores/notifications";
import { useOfflineStore } from "@/stores/offline";
import { usePreferencesStore } from "@/stores/preferences";

export interface ExpiringBatch {
  id: string;
  batchCode: string;
  ingredientId: string;
  ingredient?: { name?: string; unit?: string } | null;
  quantity: string | number;
  expiryDate: string;
  daysUntilExpiry: number;
  expiryStatus: "expired" | "today" | "soon";
}

export interface AdjustmentInput {
  ingredientId: string;
  quantity: string;
  reason: string;
}

export interface AdjustmentNotice {
  tone: "success" | "warning" | "danger";
  message: string;
}

/** GET /ingredients/inventory/batches/expiring — existing read-only endpoint. */
export function useExpiringBatches(days = 7) {
  const { can } = useAccess();
  const authenticated = useSessionStore((state) => state.authenticated);
  return useQuery({
    queryKey: ["pos", "inventory", "expiring", days],
    queryFn: ({ signal }) =>
      posRequest(() =>
        posApi.get<ExpiringBatch[]>(
          `${API_ROUTES.inventory}/batches/expiring?days=${days}`,
          { signal },
        ),
      ),
    enabled: authenticated && can(PERMISSIONS.inventory.view),
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });
}

/**
 * Ported from the deleted legacy inventory route: validate with the shared
 * stockAdjustmentSchema, send through the real /adjust endpoint when online,
 * otherwise persist a STOCK_ADJUSTMENT operation for the sync dispatcher.
 * A terminal 4xx is shown and never queued for replay.
 */
export function useInventoryScreenData() {
  const queryClient = useQueryClient();
  const { locale } = useLocale();
  const { can } = useAccess();
  const { user } = useAuth();
  const canManage = can(ACTION_PERMISSIONS.manageInventory);
  const online = useOnlineStatus();
  const branchPreference = usePreferencesStore((state) => state.branchId);
  const stock = useIngredientStock();
  const batches = useExpiringBatches();
  const branches = useBranches();

  const adjust = useMutation({
    mutationFn: (payload: unknown) =>
      posRequest(() => posApi.post(`${API_ROUTES.inventory}/adjust`, payload)),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: stockKeys.all });
      void queryClient.invalidateQueries({ queryKey: ["inventory"] });
    },
  });

  const submitAdjustment = useCallback(
    async (input: AdjustmentInput): Promise<AdjustmentNotice> => {
      if (!canManage) {
        return { tone: "danger", message: "Your role cannot adjust stock." };
      }
      const branchId = resolveRequestBranchId(
        user?.branchId,
        branchPreference,
        branches.data?.[0]?.id,
      );
      const parsed = stockAdjustmentSchema.safeParse({
        branchId: branchId ?? "default",
        ingredientId: input.ingredientId,
        type: "ADJUSTMENT",
        quantity: Number(input.quantity),
        reason: input.reason.trim() || undefined,
      });
      if (!parsed.success) {
        return {
          tone: "danger",
          message: translateKnownMessage(
            locale,
            parsed.error.issues[0]?.message,
            "validation.stock.quantityNonZero",
          ),
        };
      }

      const operation = createOfflineOperation({ type: "STOCK_ADJUSTMENT", payload: parsed.data });
      if (online) {
        try {
          await adjust.mutateAsync(operation.payload);
          try {
            await useNotificationStore.getState().add({
              titleKey: "inventory.actions.adjust",
              ...(parsed.data.reason ? { bodySegments: [{ text: parsed.data.reason }] } : {}),
              kind: "stock",
            });
          } catch {
            // The adjustment is saved; a failed local notification must not queue a duplicate.
          }
          return { tone: "success", message: "Stock adjusted and synced." };
        } catch (error) {
          if (classifySyncFailure(error) === "terminal") {
            return {
              tone: "danger",
              message: resolveLocalizedError(locale, error, "api.errors.validationFailed"),
            };
          }
          // Transport/5xx failures are safe to replay with the idempotency key.
        }
      }

      try {
        await useOfflineStore.getState().enqueue(operation);
      } catch {
        return { tone: "danger", message: "Could not save the adjustment offline. Try again." };
      }
      // The queue is persisted and replayed by the dispatcher; leave the
      // online cache untouched until that replay succeeds.
      return { tone: "warning", message: "Adjustment queued. It will sync when you are back online." };
    },
    [adjust, branchPreference, branches.data, canManage, locale, online, user?.branchId],
  );

  return { canManage, online, stock, batches, submitAdjustment, adjustPending: adjust.isPending };
}
