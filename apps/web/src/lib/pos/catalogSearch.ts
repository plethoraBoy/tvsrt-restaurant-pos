/** Client-only catalogue helpers used by the live POS search and barcode box. */

export interface BarcodeMenuRecord {
  id: string;
  sku?: string | null;
  barcode?: string | null;
  variants?: readonly { sku?: string | null; available?: boolean | null }[] | null;
}

/** Lowercased code -> menu item id. Later records do not overwrite earlier ones. */
export function buildBarcodeIndex(records: readonly BarcodeMenuRecord[]): Map<string, string> {
  const index = new Map<string, string>();
  for (const record of records) {
    const codes = [record.sku, record.barcode, ...(record.variants ?? []).map((variant) => variant.sku)];
    for (const code of codes) {
      const normalized = code?.trim().toLowerCase();
      if (normalized && !index.has(normalized)) index.set(normalized, record.id);
    }
  }
  return index;
}

export function findMenuItemIdByCode(
  index: ReadonlyMap<string, string>,
  code: string,
): string | undefined {
  const normalized = code.trim().toLowerCase();
  return normalized ? index.get(normalized) : undefined;
}

export function matchesMenuQuery(
  item: {
    name?: string | null;
    nameTa?: string | null;
    description?: string | null;
    categoryId?: string | null;
  },
  query: string,
): boolean {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return true;
  return `${item.name ?? ""} ${item.nameTa ?? ""} ${item.description ?? ""}`
    .toLowerCase()
    .includes(normalized);
}

export interface CategoryCounts {
  all: number;
  byCategory: Record<string, number>;
  uncategorized: number;
}

/** Counts reflect the current text query so empty categories can be marked. */
export function countItemsByCategory(
  items: readonly { categoryId?: string }[],
  categoryIds: readonly string[],
  query: string,
): CategoryCounts {
  const matching = items.filter((item) => matchesMenuQuery(item, query));
  const byCategory: Record<string, number> = {};
  for (const id of categoryIds) byCategory[id] = 0;
  let uncategorized = 0;
  for (const item of matching) {
    if (item.categoryId && Object.hasOwn(byCategory, item.categoryId)) {
      byCategory[item.categoryId] = (byCategory[item.categoryId] ?? 0) + 1;
    } else {
      uncategorized += 1;
    }
  }
  return { all: matching.length, byCategory, uncategorized };
}
