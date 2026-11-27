/** TanStack Query hooks for the new Sell catalog. */

import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { posApi } from "@/lib/api/client";
import {
  CATALOG_BACKGROUND_REFRESH_MS,
  CATALOG_STALE_TIME,
  CATEGORIES_STALE_TIME,
  fetchCategories,
  fetchProducts,
  mergeProducts,
  sellCatalogKeys,
  type SellProduct,
} from "@/lib/api/products";
import { useSessionStore } from "@/store/session";
import { useSellUiStore } from "./store";

/**
 * Full catalog on first load; later refetches (focus / interval) send
 * `updatedSince` and merge only changed records into the cached list.
 */
export function useSellProducts() {
  const queryClient = useQueryClient();
  const authenticated = useSessionStore((state) => state.authenticated);
  const setLastSyncedAt = useSellUiStore((state) => state.setLastSyncedAt);

  const query = useQuery({
    queryKey: sellCatalogKeys.products(),
    queryFn: async ({ signal }) => {
      const cached = queryClient.getQueryData<SellProduct[]>(sellCatalogKeys.products()) ?? [];
      const since = cached.length ? useSellUiStore.getState().lastSyncedAt : null;
      const fetched = await fetchProducts(posApi, { updatedSince: since, signal });
      return since ? mergeProducts(cached, fetched) : fetched;
    },
    enabled: authenticated,
    staleTime: CATALOG_STALE_TIME,
    refetchOnWindowFocus: true,
    refetchInterval: CATALOG_BACKGROUND_REFRESH_MS,
  });

  useEffect(() => {
    if (query.dataUpdatedAt) setLastSyncedAt(new Date(query.dataUpdatedAt).toISOString());
  }, [query.dataUpdatedAt, setLastSyncedAt]);

  return query;
}

export function useSellCategories() {
  const authenticated = useSessionStore((state) => state.authenticated);
  return useQuery({
    queryKey: sellCatalogKeys.categories(),
    queryFn: ({ signal }) => fetchCategories(posApi, { signal }),
    enabled: authenticated,
    staleTime: CATEGORIES_STALE_TIME,
    refetchOnWindowFocus: true,
    refetchInterval: CATEGORIES_STALE_TIME,
  });
}
