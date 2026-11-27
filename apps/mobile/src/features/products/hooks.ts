/** TanStack Query hooks for the new Products/Stock screen. */

import { useQuery } from "@tanstack/react-query";
import { posApi } from "@/lib/api/client";
import { CATALOG_STALE_TIME, fetchProducts, sellCatalogKeys } from "@/lib/api/products";
import { useAccess } from "@/providers/AccessProvider";
import { useSessionStore } from "@/store/session";
import { PRODUCT_SECTION_PERMISSIONS } from "@/features/settings/screenAccess";
import { fetchIngredientStock, STOCK_STALE_TIME, stockKeys } from "./stock";

export function useStockProducts() {
  const { can } = useAccess();
  const authenticated = useSessionStore((state) => state.authenticated);
  const allowed = can(PRODUCT_SECTION_PERMISSIONS.lookup);
  return useQuery({
    queryKey: sellCatalogKeys.products(),
    queryFn: ({ signal }) => fetchProducts(posApi, { signal }),
    enabled: authenticated && allowed,
    staleTime: CATALOG_STALE_TIME,
    refetchOnWindowFocus: true,
  });
}

export function useIngredientStock() {
  const { can } = useAccess();
  const authenticated = useSessionStore((state) => state.authenticated);
  const allowed = can(PRODUCT_SECTION_PERMISSIONS.stock);
  return useQuery({
    queryKey: stockKeys.inventory(),
    queryFn: ({ signal }) => fetchIngredientStock(posApi, { signal }),
    enabled: authenticated && allowed,
    staleTime: STOCK_STALE_TIME,
    refetchOnWindowFocus: true,
  });
}
