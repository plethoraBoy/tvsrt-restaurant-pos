"use client";

import { useEffect, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { LooseMenuRecord } from "@restaurant-pos/pos-core";
import type { TaxRule } from "@restaurant-pos/types";
import api from "@/lib/api";
import { readCached, writeCached } from "@/lib/offline/cache";
import { queryKeys, queryOptionsFor } from "@/lib/query/keys";
import { DEFAULT_TAX_RULE, type PosCustomer } from "@/store/cartStore";

const EMPTY_MENU: LooseMenuRecord[] = [];
const EMPTY_FLOORS: FloorRecord[] = [];
const EMPTY_CUSTOMERS: PosCustomer[] = [];

/** Raw menu row as served by the catalogue API. */
export interface PosMenuRecord extends LooseMenuRecord {
  sku?: string | null;
  barcode?: string | null;
}

export interface CategoryRecord {
  id: string;
  name: string;
  nameTa?: string | null;
  sortOrder?: number;
}

export interface FloorTableRecord {
  id: string;
  number: string;
  capacity: number;
  status: string;
}

export interface FloorRecord {
  id: string;
  branchId?: string;
  name: string;
  tables: FloorTableRecord[];
}

interface TaxConfigRecord {
  id?: string;
  cgst: number | string;
  sgst: number | string;
  igst: number | string;
  active?: boolean;
}

export function usePosData(branchId?: string) {
  const categories = useQuery({
    queryKey: queryKeys.menu.categories(),
    queryFn: async () => (await api.get<CategoryRecord[]>("/categories")).data,
    ...queryOptionsFor("menu"),
  });

  const menuItems = useQuery({
    queryKey: queryKeys.menu.items(),
    queryFn: async () => (await api.get<PosMenuRecord[]>("/menu-items")).data,
    // A stable empty array avoids re-rendering POS consumers on empty results.
    select: (rows) => rows ?? (EMPTY_MENU as PosMenuRecord[]),
    ...queryOptionsFor("menu"),
  });

  const floors = useQuery({
    queryKey: queryKeys.tables.floors(branchId),
    queryFn: async () =>
      (await api.get<FloorRecord[]>("/floors", { params: { branchId } })).data,
    select: (rows) => rows ?? EMPTY_FLOORS,
    ...queryOptionsFor("tables"),
  });

  const customers = useQuery({
    queryKey: queryKeys.customers.pos(),
    queryFn: async () => (await api.get<PosCustomer[]>("/customers")).data,
    select: (rows) => rows ?? EMPTY_CUSTOMERS,
    ...queryOptionsFor("customers"),
  });

  const taxConfigs = useQuery({
    queryKey: queryKeys.payments.taxConfigs(),
    queryFn: async () => (await api.get<TaxConfigRecord[]>("/payments/tax-configs")).data,
    ...queryOptionsFor("payments"),
  });

  const queryClient = useQueryClient();
  const floorsCacheKey = `floors:${branchId ?? "all"}`;

  // Explicit offline read path: prime the Query cache from Dexie when the
  // network query has not produced data yet (e.g. offline boot).
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [menu, categoriesCached, floorsCached, customersCached] = await Promise.all([
        readCached<LooseMenuRecord[]>("cachedMenu", "menu-items"),
        readCached<CategoryRecord[]>("cachedMenu", "categories"),
        readCached<FloorRecord[]>("cachedTables", floorsCacheKey),
        readCached<PosCustomer[]>("cachedTables", "customers"),
      ]);
      if (cancelled) return;
      if (menu && !queryClient.getQueryData(queryKeys.menu.items())) {
        queryClient.setQueryData(queryKeys.menu.items(), menu);
      }
      if (categoriesCached && !queryClient.getQueryData(queryKeys.menu.categories())) {
        queryClient.setQueryData(queryKeys.menu.categories(), categoriesCached);
      }
      if (floorsCached && !queryClient.getQueryData(queryKeys.tables.floors(branchId))) {
        queryClient.setQueryData(queryKeys.tables.floors(branchId), floorsCached);
      }
      if (customersCached && !queryClient.getQueryData(queryKeys.customers.pos())) {
        queryClient.setQueryData(queryKeys.customers.pos(), customersCached);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [queryClient, branchId, floorsCacheKey]);

  useEffect(() => {
    if (menuItems.data) void writeCached("cachedMenu", "menu-items", menuItems.data);
  }, [menuItems.data]);
  useEffect(() => {
    if (categories.data) void writeCached("cachedMenu", "categories", categories.data);
  }, [categories.data]);
  useEffect(() => {
    if (floors.data) void writeCached("cachedTables", floorsCacheKey, floors.data);
  }, [floors.data, floorsCacheKey]);
  useEffect(() => {
    if (customers.data) void writeCached("cachedTables", "customers", customers.data);
  }, [customers.data]);

  const taxRule: TaxRule = useMemo(() => {
    const active = taxConfigs.data?.find((config) => config.active) ?? taxConfigs.data?.[0];
    if (!active) return DEFAULT_TAX_RULE;
    return {
      cgstRate: Number(active.cgst) || 0,
      sgstRate: Number(active.sgst) || 0,
      igstRate: Number(active.igst) || 0,
      mode: "EXCLUSIVE",
      interState: false,
    };
  }, [taxConfigs.data]);

  return { categories, menuItems, floors, customers, taxRule };
}
