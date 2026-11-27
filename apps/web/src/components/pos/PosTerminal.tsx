"use client";

import {
  buildOrderDraft,
  formatMinor,
  normalizeMenu,
  tryCartTotals,
  type PosMenuItemView,
} from "@restaurant-pos/pos-core";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CircleDot, ShoppingBag, UtensilsCrossed } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import api from "@/lib/api";
import { queryKeys } from "@/lib/query/keys";
import { enqueue, syncQueue } from "@/lib/offlineQueue";
import { useApiErrorMessage } from "@/hooks/useApiErrorMessage";
import { usePosData } from "@/hooks/usePosData";
import { useAuthStore } from "@/store/authStore";
import { selectCart, useCartSelector, useCartStore } from "@/store/cartStore";
import CartPanel from "./CartPanel";
import ItemCustomizer from "./ItemCustomizer";
import MenuBrowser from "./MenuBrowser";
import { Toast, type ToastMessage } from "./ui";

interface BackendOrderResponse {
  id: string;
  orderNumber: string;
}

type OrderDraft = Extract<ReturnType<typeof buildOrderDraft>, { ok: true }>;

export default function PosTerminal() {
  const t = useTranslations();
  const locale = useLocale();
  const apiError = useApiErrorMessage();
  const queryClient = useQueryClient();
  const branchId = useAuthStore((state) => state.user?.branchId);
  const cart = useCartSelector(selectCart);

  const { categories, menuItems, floors, customers, taxRule } = usePosData(branchId);
  const [categoryId, setCategoryId] = useState<string | undefined>();
  const [search, setSearch] = useState("");
  const [customizing, setCustomizing] = useState<PosMenuItemView | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [mobileView, setMobileView] = useState<"menu" | "cart">("menu");

  const hydrate = useCartStore((state) => state.hydrate);
  const setTaxRule = useCartStore((state) => state.setTaxRule);
  useEffect(() => hydrate(), [hydrate]);
  useEffect(() => setTaxRule(taxRule), [setTaxRule, taxRule]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const sync = () =>
      void syncQueue((body, idempotencyKey) =>
        api.post("/orders", body, { headers: { "Idempotency-Key": idempotencyKey } }),
      );
    window.addEventListener("online", sync);
    sync();
    return () => window.removeEventListener("online", sync);
  }, []);

  const notify = (text: string, tone: ToastMessage["tone"] = "info") =>
    setToast({ id: Date.now(), tone, text });

  const items = useMemo(() => {
    const normalized = normalizeMenu(menuItems.data ?? [], taxRule);
    const byCategory = categoryId
      ? normalized.filter((item) => item.categoryId === categoryId)
      : normalized;
    const query = search.trim().toLowerCase();
    if (!query) return byCategory;
    return byCategory.filter((item) =>
      `${item.name} ${item.nameTa ?? ""} ${item.description ?? ""}`.toLowerCase().includes(query),
    );
  }, [menuItems.data, categoryId, search, taxRule]);

  const cartCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const line of cart.lines) counts[line.menuItemId] = (counts[line.menuItemId] ?? 0) + line.quantity;
    return counts;
  }, [cart.lines]);

  const totals = useMemo(
    () => tryCartTotals(cart.lines, cart.charges, taxRule),
    [cart.lines, cart.charges, taxRule],
  );

  const placeOrder = useMutation({
    mutationFn: async (draft: OrderDraft) => {
      const response = await api.post<BackendOrderResponse>("/orders", draft.body, {
        headers: { "Idempotency-Key": draft.idempotencyKey },
      });
      return response.data;
    },
    onSuccess: (response) => {
      cart.clear();
      notify(t("pos.messages.orderPlaced") + ` · ${response.orderNumber}`, "success");
      void queryClient.invalidateQueries({ queryKey: queryKeys.orders.all() });
      void queryClient.invalidateQueries({ queryKey: queryKeys.reports.all() });
    },
    onError: (error: Error, draft) => {
      if (!navigator.onLine) {
        // Reuse the same key so a retry can never create a duplicate order.
        enqueue({ body: draft.body, idempotencyKey: draft.idempotencyKey });
        cart.clear();
        notify(t("pos.messages.offlineQueued"), "info");
        return;
      }
      const message = error.message ?? "";
      notify(message.startsWith("validation.") ? t(message) : apiError(error), "error");
    },
  });

  const submitOrder = () => {
    const draft = buildOrderDraft({
      branchId: branchId ?? "default",
      orderType: cart.orderType,
      lines: cart.lines,
      tableId: cart.tableId,
      customerId: cart.customerId,
      notes: cart.notes,
      charges: cart.charges,
      serviceTaxRule: taxRule,
    });
    if (!draft.ok) {
      notify(t(draft.message), "error");
      return;
    }
    placeOrder.mutate(draft);
  };

  const activeCount = cart.lines.reduce((sum, line) => sum + line.quantity, 0);

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 text-foreground">
      <header className="pos-header p-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-[var(--radius-md)] border border-sidebar-border bg-sidebar-active text-sidebar-foreground">
            <UtensilsCrossed size={18} aria-hidden />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-lg font-semibold tracking-tight">{t("pos.title")}</h1>
              <span className="status-badge status-success gap-1.5 px-2 py-0.5 text-micro font-semibold uppercase tracking-wide">
                <CircleDot size={12} aria-hidden /> {t("kitchen.connection.live")}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-sidebar-muted">{t("app.tagline")}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="hidden min-w-[var(--layout-pos-badge-min-width-sm)] flex-col items-end rounded-[var(--radius-md)] border border-sidebar-border bg-sidebar-active px-3 py-1.5 lg:flex">
            <strong className="text-base font-semibold tabular-nums text-sidebar-foreground">{activeCount}</strong>
            <span className="text-micro font-semibold uppercase tracking-wide text-sidebar-muted">
              {t("common.labels.items")}
            </span>
          </div>
          <div className="hidden min-w-[var(--layout-pos-badge-min-width-lg)] flex-col items-end rounded-[var(--radius-md)] border border-sidebar-border bg-sidebar-active px-3 py-1.5 lg:flex">
            <strong className="text-base font-semibold tabular-nums text-sidebar-foreground">
              {formatMinor(totals?.totalMinor ?? 0, locale)}
            </strong>
            <span className="text-micro font-semibold uppercase tracking-wide text-sidebar-muted">
              {t("pos.cart.grandTotal")}
            </span>
          </div>
          <button
            type="button"
            className="btn-secondary h-10 border-sidebar-border bg-sidebar-active text-sidebar-foreground hover:bg-sidebar-active/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 lg:hidden"
            onClick={() => setMobileView((view) => (view === "menu" ? "cart" : "menu"))}
          >
            {mobileView === "menu" ? (
              <><ShoppingBag size={16} aria-hidden /> {t("pos.cart.title")} ({activeCount})</>
            ) : (
              <><UtensilsCrossed size={16} aria-hidden /> {t("pos.allItems")}</>
            )}
          </button>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_var(--layout-pos-cart-width-sm)] xl:grid-cols-[minmax(0,1fr)_var(--layout-pos-cart-width-md)]">
        <MenuBrowser
          className={cn(
            "min-h-0",
            mobileView === "cart" ? "hidden lg:flex" : "flex",
          )}
          items={items}
          categories={categories.data ?? []}
          categoryId={categoryId}
          onCategoryChange={setCategoryId}
          search={search}
          onSearchChange={setSearch}
          loading={menuItems.isLoading}
          onSelect={setCustomizing}
          cartCounts={cartCounts}
        />
        <CartPanel
          className={cn(
            "min-h-0",
            mobileView === "menu" ? "hidden lg:flex" : "flex",
          )}
          locale={locale}
          floors={floors.data ?? []}
          customers={customers.data ?? []}
          totals={totals}
          placing={placeOrder.isPending}
          onPlaceOrder={submitOrder}
          onNotify={notify}
        />
      </div>

      <ItemCustomizer
        key={customizing?.id ?? "none"}
        item={customizing}
        locale={locale}
        onClose={() => setCustomizing(null)}
        onAdd={(line) => cart.addLine(line)}
      />
      <Toast message={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
