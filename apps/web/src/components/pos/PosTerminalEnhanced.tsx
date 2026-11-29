"use client";

import {
  buildCartLine,
  buildOrderDraft,
  formatMinor,
  localizedItemName,
  normalizeMenu,
  parseRupeesToMinor,
  tryCartTotals,
  type PosCartLine,
  type PosMenuItemView,
} from "@restaurant-pos/pos-core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@restaurant-pos/ui";
import { ArrowLeft, CircleDot, ClipboardList, ShoppingBag, UtensilsCrossed } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type ComponentProps } from "react";
import { Link } from "@/i18n/navigation";
import api from "@/lib/api";
import { queryKeys } from "@/lib/query/keys";
import { cn } from "@/lib/cn";
import { enqueue, syncQueue } from "@/lib/offlineQueue";
import { captureWebException } from "@/lib/monitoring";
import {
  buildBarcodeIndex,
  countItemsByCategory,
  findMenuItemIdByCode,
  matchesMenuQuery,
} from "@/lib/pos/catalogSearch";
import {
  buildPaymentRequest,
  buildReceiptRequest,
  type PosPaymentMethod,
  type PosReceiptFormat,
} from "@/lib/pos/checkout";
import { queueOfflinePayment } from "@/lib/pos/offlineBilling";
import {
  enqueuePrintJob,
  markPrintJobFailed,
  updatePrintJob,
} from "@/lib/pos/printQueue";
import { useApiErrorMessage } from "@/hooks/useApiErrorMessage";
import { useConnectivity } from "@/hooks/useConnectivity";
import { usePosHardwareStatus } from "@/hooks/usePosHardwareStatus";
import { usePosLiveSync } from "@/hooks/usePosLiveSync";
import {
  createHeldDraft,
  deleteHeldDraft,
  listHeldDrafts,
  updateHeldDraft,
  type HeldOrderDraft,
} from "@/lib/pos/heldDrafts";
import {
  buildNativeKitchenTicketRequest,
  buildNativeReceiptRequest,
  getPosHardwareBridge,
  resolvePrinterStatus,
} from "@/lib/pos/hardware";
import { usePosLayoutStore } from "@/lib/pos/layoutStore";
import { usePosData, type PosMenuRecord } from "@/hooks/usePosData";
import { useAuthStore } from "@/store/authStore";
import { selectCart, useCartSelector, useCartStore, type PosCartSnapshot } from "@/store/cartStore";
import CustomizationEditor from "./CustomizationEditor";
import HeldDraftsPanel from "./HeldDraftsPanel";
import PosCartPanel from "./PosCartPanel";
import PosMenuGrid from "./PosMenuGrid";
import PosOrderSetupCard from "./PosOrderSetupCard";
import {
  buildKitchenTicketText,
  printTextDocument,
  type PrintableTicket,
} from "./PosPrintActions";
import PosToast, { type PosToastMessage, type PosToastTone } from "./PosToast";
import { PosTouchLayoutFrame, TouchLayoutToggle } from "./PosTouchLayout";

interface BackendOrderResponse {
  id: string;
  orderNumber: string;
  subtotal?: string;
  tax?: string;
  total?: string;
}

interface InvoiceResponse {
  id: string;
  order?: { subtotal?: string; tax?: string; total?: string };
}

interface LastCheckout {
  order: BackendOrderResponse;
  ticket: PrintableTicket;
}

interface BranchOption {
  id: string;
  name: string;
}

type OrderDraft = Extract<ReturnType<typeof buildOrderDraft>, { ok: true }>;

interface SubmitVariables {
  draft: OrderDraft;
  heldDraft: HeldOrderDraft | null;
  ticket: PrintableTicket;
}

const LAST_CHECKOUT_KEY = "pos_last_checkout_v2";

function loadLastCheckout(): LastCheckout | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(LAST_CHECKOUT_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as LastCheckout;
    if (!value?.order?.id || !value.order.orderNumber || !Array.isArray(value.ticket?.lines)) return null;
    return value;
  } catch {
    return null;
  }
}

function saveLastCheckout(value: LastCheckout): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(LAST_CHECKOUT_KEY, JSON.stringify(value));
  } catch {
    // Session storage is a reprint convenience, not an order source of truth.
  }
}

export default function PosTerminalEnhanced() {
  const t = useTranslations();
  const locale = useLocale();
  const apiError = useApiErrorMessage();
  const queryClient = useQueryClient();
  const branchId = useAuthStore((state) => state.user?.branchId);
  const branches = useQuery({
    queryKey: ["branches"],
    queryFn: async () => (await api.get<BranchOption[]>("/branches")).data,
    enabled: !branchId,
  });
  // Super Admin accounts may have no branch assignment. Never send a placeholder
  // branch id: it violates the order foreign key and returns a 500.
  const resolvedBranchId = branchId ?? branches.data?.[0]?.id;
  const cart = useCartSelector(selectCart);
  const setTableId = useCartStore((state) => state.setTableId);
  const tableFromUrl = useSearchParams()?.get("table") ?? null;

  // Live table view links here with ?table=<id>; preselect it for the new order.
  useEffect(() => {
    if (tableFromUrl) setTableId(tableFromUrl);
  }, [tableFromUrl, setTableId]);
  const layoutMode = usePosLayoutStore((state) => state.mode);
  const hydrateLayout = usePosLayoutStore((state) => state.hydrate);
  const largeControls = layoutMode === "touch";
  const socketSyncState = usePosLiveSync(resolvedBranchId);
  const connectivity = useConnectivity();
  const syncState =
    connectivity.state === "syncing"
      ? "syncing"
      : socketSyncState === "offline" || connectivity.state === "offline" || connectivity.state === "sync-failed"
        ? "offline"
        : socketSyncState;
  const hardware = usePosHardwareStatus();

  const { categories, menuItems, floors, customers, taxRule } = usePosData(resolvedBranchId ?? branchId);
  const dataError = categories.isError || menuItems.isError || floors.isError || customers.isError;
  const [categoryId, setCategoryId] = useState<string | undefined>();
  const [search, setSearch] = useState("");
  const [customizing, setCustomizing] = useState<PosMenuItemView | null>(null);
  const [mobileView, setMobileView] = useState<"menu" | "cart">("menu");
  const [toast, setToast] = useState<PosToastMessage | null>(null);
  const [heldDrafts, setHeldDrafts] = useState<HeldOrderDraft[]>([]);
  const [heldSheetOpen, setHeldSheetOpen] = useState(false);
  const [activeDraft, setActiveDraft] = useState<HeldOrderDraft | null>(null);
  const [lastCheckout, setLastCheckout] = useState<LastCheckout | null>(null);
  const [barcodeMessage, setBarcodeMessage] = useState<string | null>(null);
  const [receiptFormat, setReceiptFormat] = useState<PosReceiptFormat>("80mm");
  const [cartSheetOpen, setCartSheetOpen] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [paymentRecorded, setPaymentRecorded] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PosPaymentMethod>("CASH");
  const submittingRef = useRef(false);
  const paymentSubmittingRef = useRef(false);
  const paymentKeyRef = useRef<string | null>(null);
  const lastPaymentRef = useRef<{ method: PosPaymentMethod; amountMinor: number } | null>(null);
  const deferredSearch = useDeferredValue(search);

  const hydrate = useCartStore((state) => state.hydrate);
  const setTaxRule = useCartStore((state) => state.setTaxRule);

  const notify = useCallback((text: string, tone: PosToastTone = "info") => {
    setToast({ id: Date.now(), tone, text });
  }, []);

  const refreshDrafts = useCallback(async () => {
    try {
      setHeldDrafts(await listHeldDrafts());
    } catch {
      setHeldDrafts([]);
    }
  }, []);

  const closeCustomizer = useCallback(() => setCustomizing(null), []);

  useEffect(() => {
    hydrate();
    hydrateLayout();
    let active = true;
    listHeldDrafts()
      .then((drafts) => {
        if (active) setHeldDrafts(drafts);
      })
      .catch(() => {
        if (active) setHeldDrafts([]);
      });
    return () => {
      active = false;
    };
  }, [hydrate, hydrateLayout]);

  useEffect(() => setTaxRule(taxRule), [setTaxRule, taxRule]);

  useEffect(() => {
    // Defer the session-only reprint cache until after hydration.
    queueMicrotask(() => setLastCheckout(loadLastCheckout()));
  }, []);

  useEffect(() => {
    if (lastCheckout) saveLastCheckout(lastCheckout);
  }, [lastCheckout]);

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

  const normalizedItems = useMemo(
    () => normalizeMenu(menuItems.data ?? [], taxRule),
    [menuItems.data, taxRule],
  );
  const barcodeIndex = useMemo(
    () => buildBarcodeIndex((menuItems.data ?? []) as PosMenuRecord[]),
    [menuItems.data],
  );
  const query = deferredSearch.trim().toLowerCase();
  const categoryIds = useMemo(
    () => (categories.data ?? []).map((category) => category.id),
    [categories.data],
  );
  const categoryCounts = useMemo(
    () => countItemsByCategory(normalizedItems, categoryIds, query),
    [normalizedItems, categoryIds, query],
  );
  const items = useMemo(() => {
    const byCategory = categoryId
      ? normalizedItems.filter((item) => item.categoryId === categoryId)
      : normalizedItems;
    return query ? byCategory.filter((item) => matchesMenuQuery(item, query)) : byCategory;
  }, [normalizedItems, categoryId, query]);

  const cartCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const line of cart.lines) counts[line.menuItemId] = (counts[line.menuItemId] ?? 0) + line.quantity;
    return counts;
  }, [cart.lines]);

  const totals = useMemo(
    () => tryCartTotals(cart.lines, cart.charges, taxRule),
    [cart.lines, cart.charges, taxRule],
  );

  const activeCount = cart.lines.reduce((sum, line) => sum + line.quantity, 0);
  const lastOrder = lastCheckout?.order;
  const lastTicket = lastCheckout?.ticket;
  const mobileViewLabel =
    mobileView === "menu"
      ? `${t("pos.cart.title")} (${activeCount}) · ${formatMinor(totals?.totalMinor ?? 0, locale)}`
      : t("pos.allItems");
  const activeDraftLabel = useMemo(() => {
    const firstLine = activeDraft?.snapshot.lines[0];
    return firstLine ? localizedItemName(firstLine, locale) : undefined;
  }, [activeDraft, locale]);

  const placeOrder = useMutation({
    mutationFn: async ({ draft }: SubmitVariables) => {
      const response = await api.post<BackendOrderResponse>("/orders", draft.body, {
        headers: { "Idempotency-Key": draft.idempotencyKey },
      });
      return response.data;
    },
    onSuccess: async (response, variables) => {
      const checkout: LastCheckout = {
        order: response,
        ticket: { ...variables.ticket, orderNumber: response.orderNumber },
      };
      setLastCheckout(checkout);
      saveLastCheckout(checkout);
      setPaymentRecorded(false);
      setPaymentError(null);
      paymentKeyRef.current = null;
      lastPaymentRef.current = null;
      if (variables.heldDraft) {
        await deleteHeldDraft(variables.heldDraft.id).catch(() => undefined);
      }
      cart.clear();
      setActiveDraft(null);
      notify(t("pos.messages.orderPlaced") + ` · ${response.orderNumber}`, "success");
      void queryClient.invalidateQueries({ queryKey: queryKeys.orders.all() });
      void queryClient.invalidateQueries({ queryKey: queryKeys.reports.all() });
      await refreshDrafts();
    },
    onError: async (error: Error, variables) => {
      if (!navigator.onLine) {
        // The queue deduplicates by idempotency key, so retries cannot submit twice.
        enqueue({ body: variables.draft.body, idempotencyKey: variables.draft.idempotencyKey });
        if (variables.heldDraft) {
          await deleteHeldDraft(variables.heldDraft.id).catch(() => undefined);
        }
        cart.clear();
        setActiveDraft(null);
        notify(t("pos.messages.offlineQueued"), "info");
        await refreshDrafts();
        return;
      }
      const message = error.message ?? "";
      notify(message.startsWith("validation.") ? t(message) : apiError(error), "error");
    },
    onSettled: () => {
      submittingRef.current = false;
    },
  });

  /** Uses the existing POST /payments contract; tender is display-only. */
  const recordPayment = useMutation({
    mutationFn: async ({
      orderId,
      method,
      amountMinor,
    }: {
      orderId: string;
      method: PosPaymentMethod;
      amountMinor: number;
    }) => {
      const key = paymentKeyRef.current ?? globalThis.crypto.randomUUID();
      paymentKeyRef.current = key;
      const response = await api.post("/payments", buildPaymentRequest(orderId, method, amountMinor), {
        headers: { "Idempotency-Key": key },
      });
      return response.data;
    },
    onSuccess: () => {
      setPaymentRecorded(true);
      setPaymentError(null);
      notify(t("pos.checkout.paymentSaved", { defaultValue: "Payment recorded" }), "success");
      void queryClient.invalidateQueries({ queryKey: queryKeys.orders.all() });
      void queryClient.invalidateQueries({ queryKey: queryKeys.reports.all() });
    },
    onError: (error: Error) => {
      setPaymentError(apiError(error));
      notify(
        t("pos.checkout.paymentFailed", { defaultValue: "Payment could not be recorded" }),
        "error",
      );
    },
    onSettled: () => {
      paymentSubmittingRef.current = false;
    },
  });

  const handleRecordPayment = useCallback(
    (method: PosPaymentMethod, amountMinor: number) => {
      if (!lastOrder || paymentRecorded || paymentSubmittingRef.current || amountMinor <= 0) return;
      lastPaymentRef.current = { method, amountMinor };
      paymentSubmittingRef.current = true;
      setPaymentError(null);
      recordPayment.mutate({ orderId: lastOrder.id, method, amountMinor });
    },
    [lastOrder, paymentRecorded, recordPayment],
  );

  const handleRetryPayment = useCallback(() => {
    const last = lastPaymentRef.current;
    if (last) handleRecordPayment(last.method, last.amountMinor);
  }, [handleRecordPayment]);

  const retryData = useCallback(() => {
    if (menuItems.isError) void menuItems.refetch();
    if (categories.isError) void categories.refetch();
    if (floors.isError) void floors.refetch();
    if (customers.isError) void customers.refetch();
  }, [menuItems, categories, floors, customers]);

  const submitOrder = useCallback(() => {
    if (submittingRef.current) return;
    if (!resolvedBranchId) {
      notify(t("validation.branch.required", { defaultValue: "Select a branch before placing an order" }), "error");
      return;
    }
    const idempotencyKey =
      activeDraft?.idempotencyKey ?? cart.idempotencyKey ?? globalThis.crypto.randomUUID();
    // Persist before submitting so a lost response or page reload cannot
    // generate a second key for the same order attempt.
    cart.setIdempotencyKey(idempotencyKey);
    const draft = buildOrderDraft({
      branchId: resolvedBranchId,
      orderType: cart.orderType,
      lines: cart.lines,
      tableId: cart.tableId,
      customerId: cart.customerId,
      notes: cart.notes,
      charges: cart.charges,
      serviceTaxRule: taxRule,
      idempotencyKey,
    });
    if (!draft.ok) {
      notify(t(draft.message), "error");
      return;
    }
    const table = floors.data
      ?.flatMap((floor) => floor.tables ?? [])
      .find((candidate) => candidate.id === cart.tableId);
    const ticket: PrintableTicket = {
      lines: cart.lines,
      orderType: cart.orderType,
      tableName: table
        ? `Table ${table.number}`
        : undefined,
    };
    submittingRef.current = true;
    placeOrder.mutate({ draft, heldDraft: activeDraft, ticket });
  }, [activeDraft, cart, floors.data, notify, placeOrder, resolvedBranchId, t, taxRule]);

  // Desktop shortcuts: F2 focuses search, F9 submits the current order.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === "F2") {
        event.preventDefault();
        document.querySelector<HTMLInputElement>("[data-pos-search]")?.focus();
      } else if (event.key === "F9") {
        event.preventDefault();
        submitOrder();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [submitOrder]);

  const handleHold = async () => {
    if (cart.lines.length === 0) return;
    const snapshot: PosCartSnapshot = {
      lines: cart.lines,
      notes: cart.notes,
      orderType: cart.orderType,
      tableId: cart.tableId,
      customerId: cart.customerId,
      customerName: cart.customerName,
      charges: cart.charges,
      idempotencyKey: cart.idempotencyKey,
    };
    if (activeDraft) {
      const updated = await updateHeldDraft(activeDraft.id, {
        snapshot,
        status: "held",
      }).catch(() => undefined);
      if (!updated) await createHeldDraft({ snapshot });
    } else {
      await createHeldDraft({ snapshot });
    }
    cart.clear();
    setActiveDraft(null);
    notify(t("pos.messages.orderHeld"), "info");
    await refreshDrafts();
  };

  const handleResume = async (draft: HeldOrderDraft) => {
    const updated = await updateHeldDraft(draft.id, {
      status: "active",
      snapshot: draft.snapshot,
    }).catch(() => draft);
    const snapshot = draft.snapshot;
    cart.clear();
    cart.setOrderType(snapshot.orderType);
    if (snapshot.tableId) cart.setTableId(snapshot.tableId);
    if (snapshot.customerId) {
      cart.setCustomer({
        id: snapshot.customerId,
        name: snapshot.customerName ?? "",
      });
    } else {
      cart.setCustomer(undefined);
    }
    cart.setNotes(snapshot.notes);
    cart.setCharges(snapshot.charges);
    for (const line of snapshot.lines) cart.addLine(line);
    setActiveDraft(updated ?? draft);
    notify(t("pos.messages.orderResumed"), "info");
    await refreshDrafts();
  };

  const handleRemoveDraft = async (draft: HeldOrderDraft) => {
    await deleteHeldDraft(draft.id).catch(() => undefined);
    if (activeDraft?.id === draft.id) setActiveDraft(null);
    notify(t("pos.messages.draftRemoved", { defaultValue: "Draft removed" }), "info");
    await refreshDrafts();
  };

  const handleClear = async () => {
    cart.clear();
    if (activeDraft) {
      await deleteHeldDraft(activeDraft.id).catch(() => undefined);
      setActiveDraft(null);
      await refreshDrafts();
    }
    notify(t("pos.cart.clear"), "info");
  };

  const showAdded = useCallback(
    (name: string) => {
      if (typeof window !== "undefined" && window.innerWidth < 1024) setMobileView("cart");
      notify(t("pos.messages.added", { name, defaultValue: "{name} added to the order" }), "success");
    },
    [notify, t],
  );

  /** Simple items add on the first tap; choices still open the customizer. */
  const handleTileActivate = useCallback(
    (item: PosMenuItemView) => {
      const needsCustomization =
        item.variants.some((variant) => variant.available) ||
        item.addonGroups.some((group) => group.required || group.minSelect > 0);
      if (needsCustomization) {
        setCustomizing(item);
        return;
      }
      cart.addLine(buildCartLine(item, { quantity: 1, addonIds: [] }));
      showAdded(localizedItemName(item, locale));
    },
    [cart, locale, showAdded],
  );

  const handleAddLine = (line: PosCartLine) => {
    cart.addLine(line);
    showAdded(localizedItemName(line, locale));
  };

  /** Client-only SKU/barcode lookup; no catalogue API contract change. */
  const handleBarcode = useCallback(
    (code: string) => {
      const itemId = findMenuItemIdByCode(barcodeIndex, code);
      const item = itemId ? normalizedItems.find((candidate) => candidate.id === itemId) : undefined;
      if (!item) {
        setBarcodeMessage(
          t("pos.barcode.notFound", {
            code,
            defaultValue: "No menu item found for {code}",
          }),
        );
        return;
      }
      setBarcodeMessage(null);
      if (!item.available) {
        setBarcodeMessage(
          t("pos.barcode.unavailable", {
            code,
            defaultValue: "{code} is currently unavailable",
          }),
        );
        return;
      }
      handleTileActivate(item);
    },
    [barcodeIndex, normalizedItems, t, handleTileActivate],
  );

  const printFallback = (
    title: string,
    body: string,
    paper: "58mm" | "80mm" = "80mm",
  ): boolean => {
    if (printTextDocument(title, body, paper)) {
      if (hardware.bridgeAvailable) {
        notify(
          t("pos.messages.printerOffline", {
            defaultValue: "Printer offline; browser print dialog opened",
          }),
          "info",
        );
      }
      return true;
    }
    notify(
      t("common.states.error", { defaultValue: "Printing is unavailable in this browser" }),
      "error",
    );
    return false;
  };

  const emitKitchenTicket = async (
    source: PrintableTicket,
    order?: { id?: string; orderNumber?: string },
  ) => {
    if (source.lines.length === 0) return;
    const orderNumber = order?.orderNumber ?? source.orderNumber;
    const title = `KOT ${orderNumber ?? "draft"}`;
    const text = buildKitchenTicketText({ ...source, orderNumber, locale });
    // Persist first: a crashed print window or printer restart must not lose
    // the ticket. Status is updated when the native/browser attempt resolves.
    const job = enqueuePrintJob({
      type: "KOT",
      payload: {
        title,
        text,
        locale,
        orderId: order?.id,
        orderNumber,
        tableName: source.tableName,
        orderType: source.orderType,
      },
    });
    const finish = (printed: boolean) => {
      if (printed) {
        void updatePrintJob(job.id, { status: "printed" });
      } else {
        markPrintJobFailed(job.id, new Error("Kitchen ticket could not be printed"));
      }
    };
    const bridge = getPosHardwareBridge();
    if (bridge && hardware.printer === "online") {
      try {
        const status = await bridge.printKitchenTicket(
          buildNativeKitchenTicketRequest({
            locale,
            orderId: order?.id,
            orderNumber,
            lines: source.lines,
          }),
        );
        await hardware.refresh();
        if (resolvePrinterStatus(status) !== "online") throw new Error("Printer unavailable");
        finish(true);
        notify(t("pos.messages.printed", { defaultValue: "Sent to printer" }), "success");
        return;
      } catch (error) {
        captureWebException(error, { operation: "print" });
        finish(false);
        notify(t("common.states.error", { defaultValue: "Kitchen ticket could not be printed" }), "error");
        return;
      }
    }
    finish(printFallback(title, text));
  };

  const handlePrintKot = () => {
    const source = lastTicket ?? {
      lines: cart.lines,
      orderNumber: undefined,
      tableName: undefined,
      orderType: cart.orderType,
    };
    void emitKitchenTicket(source, lastOrder);
  };

  /** Saves the current order as a held draft and prints its kitchen ticket. */
  const handleSaveAndPrint = async () => {
    if (cart.lines.length === 0) return;
    const table = floors.data
      ?.flatMap((floor) => floor.tables ?? [])
      .find((candidate) => candidate.id === cart.tableId);
    const source: PrintableTicket = {
      lines: cart.lines,
      orderNumber: undefined,
      tableName: table ? `Table ${table.number}` : undefined,
      orderType: cart.orderType,
    };
    await emitKitchenTicket(source);
    await handleHold();
  };

  // Bills are only printed from the authoritative invoice rendered by the
  // backend. No receipt totals are reconstructed in the browser.
  const handlePrintBill = async () => {
    if (!lastOrder || !lastTicket) return;

    // Offline billing: the logical payment attempt is persisted with a stable
    // UUID key and replayed against the existing POST /payments contract when
    // the shared sync engine comes back online. The online path is untouched.
    if (syncState === "offline" || (typeof navigator !== "undefined" && !navigator.onLine)) {
      const queued = queueOfflinePayment({
        orderId: lastOrder.id,
        method: paymentMethod,
        amountMinor: parseRupeesToMinor(lastOrder.total ?? "0"),
      });
      notify(
        t("pos.messages.offlinePaymentQueued", {
          reference: queued.receiptReference,
          defaultValue: "Payment queued offline · local receipt {reference}",
        }),
        "info",
      );
      return;
    }

    let job: ReturnType<typeof enqueuePrintJob> | undefined;
    try {
      const invoice = await api.get<InvoiceResponse>(`/invoices/order/${lastOrder.id}`);
      if (!invoice.data?.id) throw new Error("Invoice not available");
      const request = buildReceiptRequest(invoice.data.id, receiptFormat, locale);
      const title = `${lastOrder.orderNumber} receipt`;
      let receiptText = "";
      if (request.responseType === "blob") {
        const pdf = await api.get<Blob>(request.url, { responseType: "blob" });
        const blob =
          pdf.data instanceof Blob ? pdf.data : new Blob([String(pdf.data)], { type: "application/pdf" });
        const objectUrl = URL.createObjectURL(blob);
        const preview = window.open(objectUrl, "_blank");
        if (!preview) {
          URL.revokeObjectURL(objectUrl);
          throw new Error("PDF preview was blocked");
        }
        preview.focus();
        receiptText = `${title} · A4 PDF`;
      } else {
        const receipt = await api.get<string>(request.url, {
          responseType: "text",
          transformResponse: [(value: unknown) => String(value)],
        });
        receiptText = receipt.data;
      }
      job = enqueuePrintJob({
        type: "RECEIPT",
        payload: {
          title,
          text: receiptText,
          locale,
          orderId: lastOrder.id,
          orderNumber: lastOrder.orderNumber,
        },
      });
      if (request.responseType === "blob") {
        void updatePrintJob(job.id, { status: "printed" });
        notify(t("pos.print.pdfOpened", { defaultValue: "A4 invoice opened for printing" }), "success");
        return;
      }
      const bridge = getPosHardwareBridge();
      if (bridge && hardware.printer === "online") {
        const status = await bridge.printReceipt(
          buildNativeReceiptRequest({
            locale,
            orderId: lastOrder.id,
            orderNumber: lastOrder.orderNumber,
            lines: lastTicket.lines,
            subtotal: lastOrder.subtotal ?? invoice.data.order?.subtotal,
            tax: lastOrder.tax ?? invoice.data.order?.tax,
            total: lastOrder.total ?? invoice.data.order?.total,
          }),
        );
        await hardware.refresh();
        if (resolvePrinterStatus(status) !== "online") throw new Error("Printer unavailable");
        void updatePrintJob(job.id, { status: "printed" });
        notify(t("pos.messages.printed", { defaultValue: "Sent to printer" }), "success");
        return;
      }
      if (
        printFallback(title, receiptText, receiptFormat === "58mm" ? "58mm" : "80mm")
      ) {
        void updatePrintJob(job.id, { status: "printed" });
      } else {
        markPrintJobFailed(job.id, new Error("Receipt could not be printed"));
      }
    } catch (error) {
      captureWebException(error, { operation: "print" });
      if (job) markPrintJobFailed(job.id, error);
      notify(t("pos.print.invoicePending", { defaultValue: "Record payment to enable the customer receipt" }), "error");
    }
  };

  const cartPanelProps: ComponentProps<typeof PosCartPanel> = {
    locale,
    floors: floors.data ?? [],
    totals,
    placing: placeOrder.isPending,
    onPlaceOrder: submitOrder,
    onHold: () => void handleHold(),
    onSaveAndPrint: () => void handleSaveAndPrint(),
    onClear: () => void handleClear(),
    largeControls,
    activeDraftLabel,
    orderNumber: lastOrder?.orderNumber,
    lastTicket: lastTicket ?? undefined,
    billReady: Boolean(lastOrder),
    onPrintBill: () => void handlePrintBill(),
    printer: hardware.printer,
    printerMessage: hardware.message,
    onPrintKot: () => void handlePrintKot(),
    order: lastOrder ?? null,
    paymentRecorded,
    paying: recordPayment.isPending,
    paymentError,
    paymentMethod,
    onPaymentMethodChange: setPaymentMethod,
    onRecordPayment: handleRecordPayment,
    onRetryPayment: handleRetryPayment,
    receiptFormat,
    onReceiptFormatChange: setReceiptFormat,
  };

  return (
    <PosTouchLayoutFrame className="deck-wrap overflow-x-hidden pb-24 md:pb-0">
      <header className="deck-head pos-header gap-2 p-4 sm:gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-[var(--radius-md)] border border-sidebar-border bg-sidebar-active text-sidebar-foreground">
            <UtensilsCrossed size={18} aria-hidden />
          </span>
          <div className="min-w-0">
            <div className="flex min-w-0 items-center gap-2">
              <h1 className="truncate text-lg font-semibold tracking-tight">{t("pos.title")}</h1>
              <span
                data-pos-sync={syncState}
                className={cn(
                  "status-badge gap-1.5 px-2 py-0.5 text-micro font-semibold uppercase tracking-wide",
                  syncState === "online"
                    ? "status-success"
                    : syncState === "offline"
                      ? "status-danger"
                      : "status-warning",
                )}
              >
                <CircleDot size={12} aria-hidden />
                <span>
                  {syncState === "online"
                    ? t("pos.sync.online", { defaultValue: "Live" })
                    : syncState === "offline"
                      ? t("pos.sync.offline", { defaultValue: "Offline" })
                      : syncState === "syncing"
                        ? t("pos.sync.syncing", { defaultValue: "Syncing" })
                        : t("pos.sync.connecting", { defaultValue: "Connecting" })}
                </span>
              </span>
            </div>
            <p className="mt-0.5 truncate text-xs text-sidebar-muted">{t("app.tagline")}</p>
          </div>
        </div>

        <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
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
          <Link
            href="/"
            aria-label={t("nav.dashboard")}
            title={t("nav.dashboard")}
            className="btn-secondary size-11 shrink-0 px-0 sm:h-10 sm:w-auto sm:px-3 border-sidebar-border bg-sidebar-active text-sidebar-foreground hover:bg-sidebar-active/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
          >
            <ArrowLeft size={16} aria-hidden />
            <span className="hidden sm:inline">{t("nav.dashboard")}</span>
          </Link>
          <button
            type="button"
            data-pos-held-orders
            aria-label={`${t("pos.held.title", { defaultValue: "Held orders" })} (${heldDrafts.length})`}
            title={`${t("pos.held.title", { defaultValue: "Held orders" })} (${heldDrafts.length})`}
            className="btn-secondary size-11 shrink-0 gap-1.5 px-0 sm:h-10 sm:w-auto sm:px-2.5 border-sidebar-border bg-sidebar-active text-sidebar-foreground hover:bg-sidebar-active/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
            onClick={() => setHeldSheetOpen(true)}
          >
            <ClipboardList size={16} aria-hidden />
            <span className="hidden sm:inline">{t("pos.held.title", { defaultValue: "Held orders" })}</span>
            <span className="status-badge status-info px-1.5 py-0 text-micro tabular-nums">{heldDrafts.length}</span>
          </button>
          <TouchLayoutToggle />
          <button
            type="button"
            aria-label={mobileViewLabel}
            title={mobileViewLabel}
            className="btn-secondary size-11 shrink-0 px-0 sm:h-10 sm:w-auto sm:px-3 border-sidebar-border bg-sidebar-active text-sidebar-foreground hover:bg-sidebar-active/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 lg:hidden"
            onClick={() => {
              if (window.innerWidth < 768) setCartSheetOpen(true);
              else setMobileView((view) => (view === "menu" ? "cart" : "menu"));
            }}
          >
            {mobileView === "menu" ? (
              <ShoppingBag size={16} aria-hidden />
            ) : (
              <UtensilsCrossed size={16} aria-hidden />
            )}
            <span className="hidden sm:inline">{mobileViewLabel}</span>
            <span
              data-pos-header-total
              className="status-badge status-info px-1.5 py-0 text-micro tabular-nums md:hidden"
              aria-live="polite"
            >
              {formatMinor(totals?.totalMinor ?? 0, locale)}
            </span>
          </button>
        </div>
      </header>

      <div
        className={cn(
          "grid min-h-0 min-w-0 flex-1 gap-2 overflow-x-hidden",
          "grid-cols-1 lg:grid-cols-[minmax(0,1fr)_var(--layout-pos-cart-width-sm)] lg:grid-rows-[auto_minmax(0,1fr)]",
          largeControls
            ? "lg:grid-cols-[minmax(0,1fr)_var(--layout-pos-cart-width-lg)]"
            : "xl:grid-cols-[minmax(0,1fr)_var(--layout-pos-cart-width-md)]",
        )}
      >
        <div className="min-w-0 lg:col-start-1 lg:row-start-1">
          <PosOrderSetupCard
            className="deck-panel h-auto"
            floors={floors.data ?? []}
            customers={customers.data ?? []}
            largeControls={largeControls}
            activeDraftLabel={activeDraftLabel}
          />
        </div>
        <div
          className={cn(
            "flex min-h-0 min-w-0 flex-col lg:col-start-1 lg:row-start-2",
            mobileView === "cart" ? "hidden lg:flex" : "flex",
          )}
        >
          <PosMenuGrid
            className="deck-panel min-h-0 flex-1"
            items={items}
            categories={categories.data ?? []}
            categoryId={categoryId}
            onCategoryChange={setCategoryId}
            search={search}
            onSearchChange={setSearch}
            loading={menuItems.isLoading}
            error={dataError}
            onRetry={retryData}
            onBarcode={handleBarcode}
            barcodeMessage={barcodeMessage}
            categoryCounts={categoryCounts}
            onSelect={setCustomizing}
            onQuickAdd={handleTileActivate}
            cartCounts={cartCounts}
            largeControls={largeControls}
          />
        </div>
        <PosCartPanel
          {...cartPanelProps}
          className={cn(
            "deck-panel min-h-0 max-md:hidden lg:col-start-2 lg:row-span-2 lg:row-start-1",
            mobileView === "menu" ? "hidden lg:flex" : "flex",
          )}
        />
      </div>

      {/* Below 768px the cart is a bottom sheet; the sticky bar keeps the total
          and pay action reachable while the menu fills the viewport. */}
      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-2 border-t border-line bg-card p-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] md:hidden">
        <button
          type="button"
          onClick={() => setCartSheetOpen(true)}
          aria-label={`${t("pos.cart.title")} (${activeCount})`}
          className="btn-secondary min-h-11 flex-1 px-3 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          <ShoppingBag size={16} aria-hidden />
          {t("pos.cart.title")} ({activeCount})
        </button>
        <strong className="min-w-0 shrink-0 text-sm tabular-nums" aria-live="polite">
          {formatMinor(totals?.totalMinor ?? 0, locale)}
        </strong>
        <button
          type="button"
          data-pos-pay-mobile
          disabled={cart.lines.length === 0 || placeOrder.isPending}
          onClick={submitOrder}
          className="btn-primary min-h-11 shrink-0 px-4 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          aria-label={t("pos.checkout.pay", { defaultValue: "Pay" })}
        >
          {placeOrder.isPending ? t("common.states.loading") : t("pos.checkout.pay", { defaultValue: "Pay" })}
        </button>
      </div>

      <Sheet open={cartSheetOpen} onOpenChange={setCartSheetOpen}>
        <SheetContent
          side="bottom"
          closeLabel={t("common.actions.close")}
          className="max-h-[88dvh] overflow-hidden p-2 md:hidden"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>{t("pos.cart.title")}</SheetTitle>
          </SheetHeader>
          <PosCartPanel {...cartPanelProps} className="min-h-[60dvh] flex-1" />
        </SheetContent>
      </Sheet>

      <Sheet open={heldSheetOpen} onOpenChange={setHeldSheetOpen}>
        <SheetContent
          side="right"
          closeLabel={t("common.actions.close")}
          className="w-[min(26rem,100vw)] p-3 sm:p-4"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>{t("pos.held.title", { defaultValue: "Held orders" })}</SheetTitle>
          </SheetHeader>
          <HeldDraftsPanel
            className="border-0 bg-transparent shadow-none"
            hideHeader
            drafts={heldDrafts}
            locale={locale}
            largeControls={largeControls}
            onResume={(draft) => {
              setHeldSheetOpen(false);
              void handleResume(draft);
            }}
            onRemove={(draft) => {
              setHeldSheetOpen(false);
              void handleRemoveDraft(draft);
            }}
          />
        </SheetContent>
      </Sheet>

      <CustomizationEditor
        key={customizing?.id ?? "none"}
        item={customizing}
        locale={locale}
        largeControls={largeControls}
        onClose={closeCustomizer}
        onAdd={handleAddLine}
      />
      <PosToast message={toast} onDismiss={() => setToast(null)} />
    </PosTouchLayoutFrame>
  );
}
