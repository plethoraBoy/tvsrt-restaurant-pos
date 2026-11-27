"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Badge, Button, type BadgeTone } from "@restaurant-pos/ui";
import {
  buildStockAlerts,
  STOCK_FILTERS,
  type StockFilter,
  type StockLevel,
} from "@/lib/inventory/lowStock";
import type { IngredientRecord, InventoryRecord } from "@/lib/inventory/types";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/PageStates";

/** Backend `GET /ingredients/reorder/alerts` response. */
export interface ReorderAlertRecord {
  ingredientId: string;
  name: string;
  branchId: string;
  current: number;
  reorderPoint: number;
  leadTimeDays: number;
  suggestedOrderQty: number;
}

interface LowStockAlertsProps {
  ingredients: readonly IngredientRecord[];
  inventory: readonly InventoryRecord[];
  alerts?: readonly ReorderAlertRecord[];
  loading?: boolean;
  error?: boolean;
}

interface DisplayAlert {
  ingredientId: string;
  name: string;
  unit: string;
  quantity: number;
  minStock: number;
  level: StockLevel;
  hasInventoryRecord: boolean;
  suggestedOrderQty?: number;
  leadTimeDays?: number;
}

const CARD_STATE_CLASS: Record<StockLevel, string> = {
  out: "border-l-danger",
  low: "border-l-warning",
  ok: "border-l-success",
};

const BADGE_STATE_TONE: Record<StockLevel, BadgeTone> = {
  out: "danger",
  low: "warning",
  ok: "success",
};

export default function LowStockAlerts({
  ingredients,
  inventory,
  alerts: backendAlerts,
  loading = false,
  error = false,
}: LowStockAlertsProps) {
  const t = useTranslations();
  const [filter, setFilter] = useState<StockFilter>("all");

  const alerts = useMemo<DisplayAlert[]>(() => {
    if (backendAlerts) {
      const units = new Map(ingredients.map((ingredient) => [ingredient.id, ingredient.unit]));
      return backendAlerts
        .map<DisplayAlert>((alert) => ({
          ingredientId: alert.ingredientId,
          name: alert.name,
          unit: units.get(alert.ingredientId) ?? "",
          quantity: alert.current,
          minStock: alert.reorderPoint,
          level: alert.current <= 0 ? "out" : "low",
          hasInventoryRecord: true,
          suggestedOrderQty: alert.suggestedOrderQty,
          leadTimeDays: alert.leadTimeDays,
        }))
        .filter((alert) => filter === "all" || alert.level === filter);
    }

    return buildStockAlerts(ingredients, inventory, filter);
  }, [backendAlerts, filter, ingredients, inventory]);

  if (loading) return <LoadingState label={t("common.states.loading")} />;
  if (error) return <ErrorState label={t("common.states.error")} />;

  return (
    <section className="panel">
      <div className="panel-header">
        <div className="flex items-center gap-2">
          <h2 className="section-title">{t("inventory.alerts.lowStock")}</h2>
          <Badge tone="warning" className="tabular-nums">{alerts.length}</Badge>
        </div>
      </div>
      <div className="panel-body space-y-4">
        <div className="toolbar">
          {STOCK_FILTERS.map((value) => (
            <Button
              key={value}
              type="button"
              size="sm"
              variant={filter === value ? "primary" : "outline"}
              onClick={() => setFilter(value)}
            >
              {t(`inventory.stockAlerts.filters.${value}`)}
            </Button>
          ))}
        </div>

        {alerts.length === 0 ? (
          <EmptyState label={t(filter === "all" ? "common.states.empty" : "common.states.noResults")} />
        ) : (
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {alerts.map((alert) => (
              <article
                key={alert.ingredientId}
                className={`card space-y-2 border-l-4 p-4 ${CARD_STATE_CLASS[alert.level]}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="truncate text-sm font-semibold text-foreground">{alert.name}</h3>
                  <Badge tone={BADGE_STATE_TONE[alert.level]}>
                    {t(`inventory.stockAlerts.levels.${alert.level}`)}
                  </Badge>
                </div>
                <p className="text-sm font-medium tabular-nums text-foreground">
                  {t("inventory.fields.stock", { quantity: alert.quantity, unit: alert.unit })}
                </p>
                <p className="field-help tabular-nums">
                  {t("common.labels.reorderPoint")}: {alert.minStock}
                </p>
                {alert.suggestedOrderQty !== undefined && (
                  <p className="field-help tabular-nums">
                    {t("common.suggested")}: {alert.suggestedOrderQty} {alert.unit}
                  </p>
                )}
                {alert.leadTimeDays !== undefined && (
                  <p className="field-help tabular-nums">
                    {t("common.labels.leadTimeDays")}: {alert.leadTimeDays}
                  </p>
                )}
                {!alert.hasInventoryRecord && (
                  <p className="field-help">{t("inventory.stockAlerts.noStockRecord")}</p>
                )}
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
