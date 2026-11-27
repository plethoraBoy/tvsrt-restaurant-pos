/**
 * Product/catalog helpers for the new Sell screen.
 *
 * This module deliberately has no React Native or client imports: the mapping,
 * query paths and SKU lookup are pure so they can be unit tested directly. The
 * caller supplies an API client (the new `posApi` from `lib/api/client`), and
 * TanStack Query hooks live in `features/sell/hooks`.
 *
 * Money is always converted to integer minor units here.
 */

import { API_ROUTES } from "@restaurant-pos/configuration";

export interface CatalogClient {
  get<T>(path: string, options?: { signal?: AbortSignal }): Promise<T>;
}

export interface SellVariant {
  id: string;
  name: string;
  sku: string | null;
  priceDeltaMinor: number;
  available: boolean;
}

export interface SellProduct {
  id: string;
  categoryId: string;
  name: string;
  description: string | null;
  priceMinor: number;
  imageUri: string | null;
  available: boolean;
  isVeg: boolean;
  badge?: string;
  taxRate: number;
  updatedAt: string | null;
  variants: SellVariant[];
}

export interface SellCategory {
  id: string;
  name: string;
  sortOrder: number;
  active: boolean;
}

export interface SkuMatch {
  product: SellProduct;
  variant: SellVariant;
}

export interface FetchCatalogOptions {
  /** ISO timestamp; the API returns only records changed since this value. */
  updatedSince?: string | null;
  signal?: AbortSignal;
}

type RawRecord = Record<string, unknown>;

/** Cache is warm for a minute; a quiet background refresh keeps prices fresh. */
export const CATALOG_STALE_TIME = 60_000;
export const CATEGORIES_STALE_TIME = 300_000;
export const CATALOG_BACKGROUND_REFRESH_MS = 120_000;

export const sellCatalogKeys = {
  all: ["sell", "catalog"] as const,
  products: () => [...sellCatalogKeys.all, "products"] as const,
  categories: () => [...sellCatalogKeys.all, "categories"] as const,
} as const;

function asRecord(value: unknown): RawRecord {
  return typeof value === "object" && value !== null ? (value as RawRecord) : {};
}

function asString(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

/** Convert an API money value to integer minor units. */
export function toMinor(value: unknown, alreadyMinor = false): number {
  const numeric = Number(value ?? 0);
  if (!Number.isFinite(numeric)) return 0;
  return alreadyMinor ? Math.round(numeric) : Math.round(numeric * 100);
}

export function buildProductsPath(updatedSince?: string | null): string {
  const since = updatedSince?.trim();
  return since ? `${API_ROUTES.menuItems}?updatedSince=${encodeURIComponent(since)}` : API_ROUTES.menuItems;
}

export function buildCategoriesPath(): string {
  return API_ROUTES.categories;
}

function normalizeVariant(raw: unknown): SellVariant | null {
  const record = asRecord(raw);
  const id = asString(record.id);
  if (!id) return null;
  const sku = asString(record.sku).trim();
  return {
    id,
    name: asString(record.name) || id,
    sku: sku || null,
    priceDeltaMinor: toMinor(record.priceDeltaMinor ?? record.priceDelta, record.priceDeltaMinor !== undefined),
    available: record.available !== false,
  };
}

/** Map one loose /menu-items record into the minor-unit view model. */
export function normalizeProduct(raw: unknown): SellProduct | null {
  const record = asRecord(raw);
  const id = asString(record.id);
  if (!id) return null;
  const category = asRecord(record.category);
  const variants = Array.isArray(record.variants)
    ? record.variants.map(normalizeVariant).filter((variant): variant is SellVariant => variant !== null)
    : [];
  const description = asString(record.description).trim();
  const badge = record.isBestseller === true ? "Bestseller" : undefined;
  return {
    id,
    categoryId: asString(record.categoryId) || asString(category.id),
    name: asString(record.name) || id,
    description: description || null,
    priceMinor: toMinor(record.priceMinor ?? record.price, record.priceMinor !== undefined),
    imageUri: asString(record.imageUrl) || null,
    available: record.available !== false && record.deletedAt === undefined,
    isVeg: record.isVeg === true,
    ...(badge ? { badge } : {}),
    taxRate: Number(record.taxRate ?? 0) || 0,
    updatedAt: typeof record.updatedAt === "string" ? record.updatedAt : null,
    variants,
  };
}

export function normalizeCategory(raw: unknown): SellCategory | null {
  const record = asRecord(raw);
  const id = asString(record.id);
  if (!id) return null;
  const sortOrder = Number(record.sortOrder ?? 0);
  return {
    id,
    name: asString(record.name) || id,
    sortOrder: Number.isFinite(sortOrder) ? sortOrder : 0,
    active: record.active !== false,
  };
}

function rowsFrom(payload: unknown): unknown[] {
  if (Array.isArray(payload)) return payload;
  const record = asRecord(payload);
  for (const key of ["items", "data"] as const) {
    if (Array.isArray(record[key])) return record[key] as unknown[];
  }
  return [];
}

/** GET /menu-items (with optional incremental `updatedSince`). */
export async function fetchProducts(client: CatalogClient, options: FetchCatalogOptions = {}): Promise<SellProduct[]> {
  const payload = await client.get<unknown>(buildProductsPath(options.updatedSince), {
    signal: options.signal,
  });
  return rowsFrom(payload).map(normalizeProduct).filter((product): product is SellProduct => product !== null);
}

/** GET /categories. */
export async function fetchCategories(client: CatalogClient, options: Pick<FetchCatalogOptions, "signal"> = {}): Promise<SellCategory[]> {
  const payload = await client.get<unknown>(buildCategoriesPath(), { signal: options.signal });
  return rowsFrom(payload).map(normalizeCategory).filter((category): category is SellCategory => category !== null);
}

/** Merge an incremental response into the cached full catalog. */
export function mergeProducts(existing: readonly SellProduct[], incoming: readonly SellProduct[]): SellProduct[] {
  const byId = new Map(existing.map((product) => [product.id, product]));
  for (const product of incoming) {
    const previous = byId.get(product.id);
    byId.set(product.id, previous ? { ...previous, ...product } : product);
  }
  return [...byId.values()];
}

/** Match a scanned code against MenuVariant.sku, case/space insensitive. */
export function findVariantBySku(products: readonly SellProduct[], code: string): SkuMatch | null {
  const needle = code.trim().toUpperCase();
  if (!needle) return null;
  for (const product of products) {
    for (const variant of product.variants) {
      if (variant.sku && variant.sku.trim().toUpperCase() === needle) return { product, variant };
    }
  }
  return null;
}

export function filterProducts(
  products: readonly SellProduct[],
  { categoryId, query }: { categoryId: string; query: string },
): SellProduct[] {
  const needle = query.trim().toLowerCase();
  return products.filter((product) => {
    if (categoryId && categoryId !== "all" && product.categoryId !== categoryId) return false;
    if (!needle) return true;
    return `${product.name} ${product.description ?? ""}`.toLowerCase().includes(needle);
  });
}
