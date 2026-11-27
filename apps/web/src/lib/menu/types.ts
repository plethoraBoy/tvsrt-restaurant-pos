export type DecimalLike = string | number | null | undefined;

export interface ApiCategory {
  id: string;
  name: string;
  nameTa?: string | null;
  imageUrl?: string | null;
  imageAlt?: string | null;
  imageCredit?: string | null;
  items?: ApiMenuItem[];
}

export interface ApiVariant {
  id: string;
  name: string;
  nameTa?: string | null;
  priceDelta: DecimalLike;
  available: boolean;
  sku?: string | null;
}

export interface ApiAddon {
  id: string;
  name: string;
  nameTa?: string | null;
  price: DecimalLike;
  available: boolean;
}

export interface ApiAddonGroup {
  id: string;
  name: string;
  nameTa?: string | null;
  required: boolean;
  minSelect: number;
  maxSelect: number;
  addons: ApiAddon[];
}

export interface ApiMenuItemAddonGroup {
  addonGroupId: string;
  addonGroup: ApiAddonGroup;
}

export interface ApiMenuItem {
  id: string;
  categoryId: string;
  category?: ApiCategory;
  name: string;
  nameTa?: string | null;
  description?: string | null;
  imageUrl?: string | null;
  imageAlt?: string | null;
  imageCredit?: string | null;
  price: DecimalLike;
  cost?: DecimalLike;
  taxRate?: DecimalLike;
  station?: string;
  isVeg: boolean;
  available: boolean;
  variants?: ApiVariant[];
  addonGroups?: ApiMenuItemAddonGroup[];
}

export interface BranchOption {
  id: string;
  name: string;
  code: string;
}

export interface ApiSchedule {
  id: string;
  menuItemId: string;
  branchId?: string | null;
  branch?: Pick<BranchOption, "id" | "name"> | null;
  dayOfWeek: number;
  startMinute: number;
  endMinute: number;
  enabled: boolean;
}

export interface ApiBranchPrice {
  id: string;
  menuItemId: string;
  branchId: string;
  branch?: BranchOption;
  price: DecimalLike;
  active: boolean;
}

export interface ImageMetadata {
  imageUrl: string;
  imageAlt: string;
  imageCredit: string;
}

export interface MenuItemForm {
  name: string;
  price: number;
  categoryId: string;
  isVeg: boolean;
  available: boolean;
  taxRate: number;
  station: string;
  description: string;
  imageUrl: string;
  imageAlt: string;
  imageCredit: string;
}

export function toNumber(value: DecimalLike): number {
  if (value === null || value === undefined || value === "") return 0;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}
