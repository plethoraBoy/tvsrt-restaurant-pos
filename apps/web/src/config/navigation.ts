import {
  Activity,
  AlertCircle,
  Archive,
  Award,
  BadgeCheck,
  Banknote,
  BanknoteArrowUp,
  BarChart3,
  Bell,
  BookOpen,
  Boxes,
  Bug,
  Building2,
  Calendar,
  CalendarClock,
  CalendarDays,
  ChartNoAxesCombined,
  CheckCircle2,
  ChefHat,
  Circle,
  ClipboardCheck,
  ClipboardList,
  Clock,
  CloudUpload,
  Code2,
  Coins,
  Cog,
  CookingPot,
  CreditCard,
  Database,
  DatabaseBackup,
  FileBarChart,
  FileCheck2,
  FileCog,
  FileText,
  Files,
  Flame,
  Gauge,
  Gift,
  Globe2,
  HardDrive,
  History,
  IdCard,
  KeyRound,
  Landmark,
  Layers,
  LayoutDashboard,
  LifeBuoy,
  ListChecks,
  LogIn,
  Mail,
  Megaphone,
  MessageSquare,
  Monitor,
  Package,
  PackageCheck,
  Palette,
  PenLine,
  Percent,
  PieChart,
  Plug,
  Plus,
  RadioTower,
  Receipt,
  ReceiptText,
  RefreshCw,
  Repeat2,
  RotateCcw,
  Scale,
  ScanLine,
  ScrollText,
  Server,
  Settings,
  Settings2,
  Shield,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  SlidersHorizontal,
  Smartphone,
  Store,
  Table2,
  Tag,
  Timer,
  Trash,
  Trash2,
  TrendingDown,
  TrendingUp,
  Truck,
  Undo2,
  UserCog,
  UserRound,
  Users,
  UsersRound,
  Wallet,
  Webhook,
  Workflow,
  Zap,
  type LucideIcon,
} from "lucide-react";
import {
  ENTERPRISE_ITEM_BY_KEY,
  ENTERPRISE_NAV_ITEMS,
  ENTERPRISE_NAV_KEYS,
  ENTERPRISE_SECTIONS,
  type EnterpriseNavItem,
  type EnterpriseSectionId,
} from "@restaurant-pos/shared";

/**
 * Central navigation registry. Desktop sidebar, mobile drawer, bottom nav,
 * search, quick actions and route guards all derive from this file so a screen
 * can only ever be defined once.
 *
 * The section structure and every entry are generated from the frozen
 * enterprise catalog. Do not hand-write navigation entries here: adding a
 * catalog item automatically adds its navigation surface, permission and
 * translation key.
 */

export type CatalogNavKey = (typeof ENTERPRISE_NAV_KEYS)[number];
export type NavKey = CatalogNavKey | "notifications" | `custom-section-${string}`;

export type NavSectionId =
  | "overview"
  | "service"
  | "kitchen"
  | "inventory"
  | "finance"
  | "customers"
  | "workforce"
  | "business"
  | "reports"
  | "audit"
  | "automation"
  | "integrations"
  | "system"
  | "custom";

export type NavAction = "notifications";

export interface NavEntry {
  /** Stable identifier. Never derived from a translated label. */
  id: NavKey;
  labelKey: string;
  icon: LucideIcon;
  /** Internal route, optionally with a hash deep link. Omitted for actions. */
  to?: string;
  /** In-app action (no route) surfaced through nav surfaces. */
  action?: NavAction;
  /** Pinned to the header quick-action grid when the route has no hash. */
  quickAction?: boolean;
  /** Visually promoted primary item (e.g. POS Terminal). */
  prominent?: boolean;
  /** Subgroup inside a section. Items without a group render before groups. */
  groupId?: string;
  permission?: string;
  /** Additional search terms; use plain words, never translated UI copy. */
  keywords?: string[];
}

export interface NavGroup {
  id: string;
  labelKey: string;
  itemIds: readonly NavKey[];
}

export interface NavSection {
  id: NavSectionId;
  labelKey: string;
  icon: LucideIcon;
  items: NavEntry[];
  /** Optional subgroups rendered after ungrouped items. */
  groups?: readonly NavGroup[];
}

export interface NavTarget {
  to: string;
  path: string;
  hash: string;
}

export function navTarget(to: string): NavTarget {
  const [path, hash = ""] = to.split("#");
  return { to, path, hash };
}

export function isNavItemActive(
  entry: NavEntry,
  pathname: string,
  hash: string,
): boolean {
  if (!entry.to) return false;
  const target = navTarget(entry.to);
  const pathActive =
    target.path === "/"
      ? pathname === "/"
      : pathname === target.path || pathname.startsWith(`${target.path}/`);
  if (!pathActive) return false;
  if (target.hash) return hash === target.hash;
  return !hash;
}

/** Prefers hash matches, then exact routes, then the most specific parent route. */
export function findActiveNavEntry<T extends NavEntry>(
  entries: readonly T[],
  pathname: string,
  hash: string,
): T | undefined {
  const candidates = entries.filter((entry) => isNavItemActive(entry, pathname, hash));
  return candidates.sort((left, right) => {
    const leftTarget = navTarget(left.to ?? "");
    const rightTarget = navTarget(right.to ?? "");
    const hashScore = Number(Boolean(rightTarget.hash)) - Number(Boolean(leftTarget.hash));
    if (hashScore !== 0) return hashScore;
    return rightTarget.path.length - leftTarget.path.length;
  })[0];
}

/** Used by the route guard: a mapped route is denied only when it has a permission. */
export function findNavEntryForPath(pathname: string): NavEntry | undefined {
  let best: NavEntry | undefined;
  for (const section of navigationSections) {
    for (const entry of section.items) {
      if (!entry.to) continue;
      const target = navTarget(entry.to);
      const matches =
        target.path === "/"
          ? pathname === "/"
          : pathname === target.path || pathname.startsWith(`${target.path}/`);
      if (!matches) continue;
      const bestPath = best?.to ? navTarget(best.to).path : "";
      if (!best || target.path.length > bestPath.length) best = entry;
    }
  }
  return best;
}

/** Stable icon per catalog key. Unknown keys use the generic fallback below. */
const NAV_ICONS: Readonly<Record<string, LucideIcon>> = {
  // 01. Overview
  executiveDashboard: LayoutDashboard,
  branchDashboard: Store,
  businessPerformance: ChartNoAxesCombined,
  // 02. Service operations
  posTerminal: ShoppingCart,
  liveTableManagement: LayoutDashboard,
  orderManagement: ClipboardList,
  orderTracking: ScanLine,
  tableManagement: Table2,
  reservations: CalendarClock,
  waitlistManagement: ListChecks,
  takeawayManagement: ShoppingBag,
  deliveryManagement: Truck,
  pendingOrders: Clock,
  syncedDrafts: CloudUpload,
  returnsCancellations: Undo2,
  // 03. Kitchen operations
  kitchenDisplaySystem: ChefHat,
  kitchenOrderQueue: Flame,
  preparingOrders: CookingPot,
  kitchenStations: RadioTower,
  recipeManagement: ClipboardCheck,
  ingredientManagement: Boxes,
  menuEngineering: BookOpen,
  menuAvailability: CheckCircle2,
  foodPreparationTiming: Timer,
  kitchenPerformance: Gauge,
  foodQualityControl: BadgeCheck,
  // 04. Inventory & procurement
  inventoryDashboard: Package,
  stockManagement: Boxes,
  stockTransfers: Truck,
  purchaseRequisitions: FileText,
  purchaseOrders: ClipboardCheck,
  goodsReceiving: PackageCheck,
  supplierManagement: Truck,
  supplierPayments: Wallet,
  batchManagement: Layers,
  expiryTracking: CalendarClock,
  wastageManagement: Trash,
  stockAdjustments: SlidersHorizontal,
  physicalStockCounting: ClipboardList,
  inventoryValuation: Scale,
  reorderManagement: Repeat2,
  // 05. Finance & accounting
  financialDashboard: ChartNoAxesCombined,
  cashRegister: Banknote,
  cashDrawerManagement: Landmark,
  cashInOut: BanknoteArrowUp,
  expenseManagement: Receipt,
  accountsPayable: FileText,
  accountsReceivable: FileCheck2,
  paymentManagement: CreditCard,
  paymentReconciliation: RefreshCw,
  refundManagement: RotateCcw,
  taxGstManagement: Landmark,
  invoiceManagement: ReceiptText,
  creditNotes: FileText,
  dayClosing: CalendarDays,
  profitLoss: TrendingUp,
  costManagement: TrendingDown,
  // 06. Customer & marketing
  customerCrm: Users,
  customerGroups: UsersRound,
  loyaltyPrograms: Gift,
  membershipManagement: IdCard,
  rewardsCoupons: Percent,
  campaignManagement: Megaphone,
  giftCards: Gift,
  customerFeedback: MessageSquare,
  complaintsManagement: LifeBuoy,
  customerSegmentation: PieChart,
  // 07. People & workforce
  staffManagement: UsersRound,
  userDirectory: UserRound,
  attendance: CalendarDays,
  shiftScheduling: CalendarClock,
  leaveManagement: Calendar,
  payroll: Wallet,
  staffPerformance: TrendingUp,
  trainingCertification: Award,
  employeeActivity: Activity,
  commissionManagement: Coins,
  // 08. Multi-branch management
  branchOverview: Store,
  branchConfiguration: Settings2,
  branchPerformance: BarChart3,
  interBranchTransfers: Truck,
  branchStockAllocation: Boxes,
  branchPricing: Tag,
  branchTaxConfiguration: Landmark,
  branchUsers: Users,
  branchComparison: ChartNoAxesCombined,
  consolidatedReports: Files,
  // 09. Reports & business intelligence
  executiveReports: FileBarChart,
  salesReports: ChartNoAxesCombined,
  productReports: Package,
  financialReports: ReceiptText,
  inventoryReports: Boxes,
  purchaseReports: ClipboardList,
  customerReports: Users,
  staffReports: UsersRound,
  kitchenReports: ChefHat,
  taxReports: Landmark,
  profitabilityAnalysis: TrendingUp,
  customReportBuilder: FileCog,
  scheduledReports: Clock,
  // 10. Audit & governance
  auditDashboard: ShieldCheck,
  activityExplorer: History,
  createHistory: Plus,
  updateHistory: PenLine,
  deleteHistory: Trash,
  restoreHistory: Undo2,
  loginSessionHistory: LogIn,
  accessControlHistory: KeyRound,
  approvalHistory: CheckCircle2,
  financialAudit: Banknote,
  inventoryAudit: Package,
  configurationAudit: Settings,
  securityEvents: Shield,
  dataExportHistory: CloudUpload,
  recycleBin: Trash2,
  complianceReports: ScrollText,
  // 11. Automation & workflows
  workflowDashboard: Workflow,
  workflowBuilder: Workflow,
  approvalWorkflows: ClipboardCheck,
  scheduledTasks: CalendarClock,
  automationRules: SlidersHorizontal,
  eventTriggers: Zap,
  notificationRules: Bell,
  lowStockAutomation: Boxes,
  expiryAlerts: AlertCircle,
  orderEscalations: TrendingUp,
  dailyClosingAutomation: CalendarDays,
  backgroundJobs: Cog,
  executionHistory: History,
  failedJobRecovery: RotateCcw,
  // 12. Integrations & connectivity
  integrationDashboard: Plug,
  paymentGateways: CreditCard,
  onlineOrdering: ShoppingBag,
  deliveryPlatforms: Truck,
  accountingIntegrations: ReceiptText,
  taxIntegrations: Landmark,
  emailSms: Mail,
  whatsapp: MessageSquare,
  apiManagement: Code2,
  webhooks: Webhook,
  externalSync: CloudUpload,
  integrationLogs: FileBarChart,
  // 13. System administration
  organizationSettings: Building2,
  businessSettings: SlidersHorizontal,
  userManagement: UserCog,
  roleManagement: ShieldCheck,
  subscriptionManagement: CreditCard,
  permissionManagement: KeyRound,
  approvalCenter: ClipboardCheck,
  applicationSettings: Settings,
  themeAppearance: Palette,
  localization: Globe2,
  deviceManagement: HardDrive,
  mobileAppManagement: Smartphone,
  desktopAppManagement: Monitor,
  websiteManagement: Globe2,
  backendApiManagement: Server,
  databaseManagement: Database,
  backupRecovery: DatabaseBackup,
  systemHealth: Activity,
  errorMonitoring: Bug,
  securityCenter: Shield,
  dataRetention: Archive,
  systemLogs: ScrollText,
};

const FALLBACK_NAV_ICON: LucideIcon = Circle;

const SECTION_ICONS: Readonly<Record<EnterpriseSectionId, LucideIcon>> = {
  overview: LayoutDashboard,
  serviceOperations: ShoppingCart,
  kitchenOperations: ChefHat,
  inventoryProcurement: Package,
  financeAccounting: Wallet,
  customerMarketing: Users,
  workforce: UsersRound,
  multiBranch: Store,
  reportsBi: ChartNoAxesCombined,
  auditGovernance: ShieldCheck,
  automationWorkflows: Workflow,
  integrationsConnectivity: Plug,
  systemAdministration: Settings,
};

const SECTION_IDS: Readonly<Record<EnterpriseSectionId, NavSectionId>> = {
  overview: "overview",
  serviceOperations: "service",
  kitchenOperations: "kitchen",
  inventoryProcurement: "inventory",
  financeAccounting: "finance",
  customerMarketing: "customers",
  workforce: "workforce",
  multiBranch: "business",
  reportsBi: "reports",
  auditGovernance: "audit",
  automationWorkflows: "automation",
  integrationsConnectivity: "integrations",
  systemAdministration: "system",
};

/**
 * Catalog keys that point at a destination already owned by a canonical entry.
 * The shared catalog is frozen (API parity and resource coverage depend on it),
 * so deduplication happens here, at the navigation registry — the single source
 * of truth for every rendered nav surface. The first definition of each route
 * wins, which also matches `findActiveNavEntry`'s stable sort order.
 */
export const DUPLICATE_NAV_KEYS: ReadonlySet<string> = new Set([
  "businessSettings", // /business-settings -> organizationSettings
  "expiryTracking", // /inventory#batches -> batchManagement
  "executionHistory", // /automation#execution-history -> backgroundJobs
  "whatsapp", // /integrations#messaging -> emailSms
  "approvalCenter", // /automation#approvals -> approvalWorkflows
]);

/** Only existing pinned hashless routes are offered as quick actions. */
const QUICK_ACTION_KEYS: ReadonlySet<string> = new Set([
  "posTerminal",
  "orderManagement",
  "reservations",
  "kitchenDisplaySystem",
  "inventoryDashboard",
  "purchaseOrders",
  "wastageManagement",
  "staffManagement",
  "salesReports",
  "businessPerformance",
  "branchOverview",
  "organizationSettings",
]);

const KEYWORD_SYNONYMS: Readonly<Record<string, readonly string[]>> = {
  executiveDashboard: ["home", "homepage", "main", "முகப்பு"],
  branchDashboard: ["outlet", "location"],
  businessPerformance: ["kpi", "insights"],
  posTerminal: ["billing", "checkout", "till", "register", "விற்பனை"],
  liveTableManagement: ["live tables", "table status", "நேரடி மேசைகள்"],
  orderManagement: ["history", "order history", "ஆர்டர்கள்"],
  orderTracking: ["track", "status"],
  pendingOrders: ["waiting", "unfinished"],
  syncedDrafts: ["held carts", "unsynced", "வரைவுகள்"],
  kitchenDisplaySystem: ["kds", "display", "சமையலறை"],
  reservations: ["bookings", "முன்பதிவுகள்"],
  inventoryDashboard: ["stock", "godown", "இருப்பு"],
  purchaseOrders: ["po", "procurement", "கொள்முதல்"],
  goodsReceiving: ["receive stock", "grn"],
  wastageManagement: ["spoilage", "waste", "வீண்"],
  taxGstManagement: ["gst", "vat", "tax", "வரி"],
  customerCrm: ["guests", "வாடிக்கையாளர்கள்"],
  loyaltyPrograms: ["rewards", "points", "விசுவாசம்"],
  rewardsCoupons: ["coupons", "offers", "தள்ளுபடிகள்"],
  staffManagement: ["employees", "team", "பணியாளர்கள்"],
  shiftScheduling: ["roster", "shifts"],
  branchOverview: ["outlets", "locations", "கிளைகள்"],
  salesReports: ["sales", "summary", "அறிக்கைகள்"],
  auditDashboard: ["logs", "history", "தணிக்கை"],
  workflowDashboard: ["workflows", "automation"],
  workflowBuilder: ["designer", "builder"],
  integrationDashboard: ["connections", "integrations"],
  applicationSettings: ["preferences", "theme", "அமைப்புகள்"],
  themeAppearance: ["design", "colors", "components", "preview", "தீம்", "வடிவமைப்பு"],
  backendApiManagement: ["api", "swagger", "பேக்எண்ட்"],
  mobileAppManagement: ["apk", "app", "மொபைல்"],
  roleManagement: ["roles", "permissions", "பங்குகள்"],
  subscriptionManagement: ["plans", "billing", "tenants", "subscriptions"],
};

function keywordsFor(item: EnterpriseNavItem): string[] {
  const fromLabel = item.label
    .toLocaleLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 1);
  return [
    ...new Set([
      ...fromLabel,
      ...(KEYWORD_SYNONYMS[item.key] ?? []),
      ...(item.permission ? [item.permission] : []),
    ]),
  ];
}

const SERVICE_NAV_GROUPS: readonly NavGroup[] = [
  { id: "floor-tables", labelKey: "navGroups.floorTables", itemIds: ["liveTableManagement", "tableManagement", "reservations", "waitlistManagement"] },
  { id: "orders", labelKey: "navGroups.orders", itemIds: ["orderManagement", "pendingOrders", "orderTracking", "syncedDrafts"] },
  { id: "fulfillment", labelKey: "navGroups.fulfillment", itemIds: ["takeawayManagement", "deliveryManagement"] },
  { id: "after-sales", labelKey: "navGroups.afterSales", itemIds: ["returnsCancellations"] },
];

const SERVICE_ENTRY_OVERRIDES: Readonly<Record<string, Partial<Pick<NavEntry, "prominent" | "groupId">>>> = {
  posTerminal: { prominent: true },
  liveTableManagement: { groupId: "floor-tables" },
  tableManagement: { groupId: "floor-tables" },
  reservations: { groupId: "floor-tables" },
  waitlistManagement: { groupId: "floor-tables" },
  orderManagement: { groupId: "orders" },
  pendingOrders: { groupId: "orders" },
  orderTracking: { groupId: "orders" },
  syncedDrafts: { groupId: "orders" },
  takeawayManagement: { groupId: "fulfillment" },
  deliveryManagement: { groupId: "fulfillment" },
  returnsCancellations: { groupId: "after-sales" },
};

const KITCHEN_NAV_GROUPS: readonly NavGroup[] = [
  { id: "live-kitchen", labelKey: "navGroups.liveKitchen", itemIds: ["kitchenDisplaySystem", "kitchenOrderQueue", "preparingOrders"] },
  { id: "prep-stations", labelKey: "navGroups.prepAndStations", itemIds: ["kitchenStations", "recipeManagement", "ingredientManagement"] },
  { id: "menu-control", labelKey: "navGroups.menuControl", itemIds: ["menuEngineering", "menuAvailability", "foodPreparationTiming"] },
  { id: "quality-performance", labelKey: "navGroups.qualityPerformance", itemIds: ["kitchenPerformance", "foodQualityControl"] },
];

const KITCHEN_ENTRY_OVERRIDES: Readonly<Record<string, Partial<Pick<NavEntry, "prominent" | "groupId">>>> = {
  kitchenDisplaySystem: { groupId: "live-kitchen" },
  kitchenOrderQueue: { groupId: "live-kitchen" },
  preparingOrders: { groupId: "live-kitchen" },
  kitchenStations: { groupId: "prep-stations" },
  recipeManagement: { groupId: "prep-stations" },
  ingredientManagement: { groupId: "prep-stations" },
  menuEngineering: { groupId: "menu-control" },
  menuAvailability: { groupId: "menu-control" },
  foodPreparationTiming: { groupId: "menu-control" },
  kitchenPerformance: { groupId: "quality-performance" },
  foodQualityControl: { groupId: "quality-performance" },
};

const OVERVIEW_NAV_GROUPS: readonly NavGroup[] = [
  { id: "executive-view", labelKey: "navGroups.executiveView", itemIds: ["executiveDashboard", "branchDashboard"] },
  { id: "performance", labelKey: "navGroups.performance", itemIds: ["businessPerformance"] },
];
const OVERVIEW_ENTRY_OVERRIDES: Readonly<Record<string, Partial<Pick<NavEntry, "groupId">>>> = {
  executiveDashboard: { groupId: "executive-view" }, branchDashboard: { groupId: "executive-view" }, businessPerformance: { groupId: "performance" },
};

const INVENTORY_NAV_GROUPS: readonly NavGroup[] = [
  { id: "stock", labelKey: "navGroups.stock", itemIds: ["inventoryDashboard", "stockManagement", "stockTransfers", "stockAdjustments", "physicalStockCounting", "inventoryValuation"] },
  { id: "purchasing", labelKey: "navGroups.purchasing", itemIds: ["purchaseRequisitions", "purchaseOrders", "goodsReceiving", "supplierManagement", "supplierPayments"] },
  { id: "tracking", labelKey: "navGroups.tracking", itemIds: ["batchManagement", "expiryTracking", "wastageManagement", "reorderManagement"] },
];
const INVENTORY_ENTRY_OVERRIDES: Readonly<Record<string, Partial<Pick<NavEntry, "groupId">>>> = {
  inventoryDashboard: { groupId: "stock" }, stockManagement: { groupId: "stock" }, stockTransfers: { groupId: "stock" }, stockAdjustments: { groupId: "stock" }, physicalStockCounting: { groupId: "stock" }, inventoryValuation: { groupId: "stock" },
  purchaseRequisitions: { groupId: "purchasing" }, purchaseOrders: { groupId: "purchasing" }, goodsReceiving: { groupId: "purchasing" }, supplierManagement: { groupId: "purchasing" }, supplierPayments: { groupId: "purchasing" },
  batchManagement: { groupId: "tracking" }, expiryTracking: { groupId: "tracking" }, wastageManagement: { groupId: "tracking" }, reorderManagement: { groupId: "tracking" },
};

const FINANCE_NAV_GROUPS: readonly NavGroup[] = [
  { id: "cash-day", labelKey: "navGroups.cashAndDay", itemIds: ["financialDashboard", "cashRegister", "cashDrawerManagement", "cashInOut", "dayClosing"] },
  { id: "payables-receivables", labelKey: "navGroups.payablesReceivables", itemIds: ["expenseManagement", "accountsPayable", "accountsReceivable", "paymentManagement", "paymentReconciliation", "refundManagement"] },
  { id: "tax-documents", labelKey: "navGroups.taxDocuments", itemIds: ["taxGstManagement", "invoiceManagement", "creditNotes"] },
  { id: "profitability", labelKey: "navGroups.profitability", itemIds: ["profitLoss", "costManagement"] },
];
const FINANCE_ENTRY_OVERRIDES: Readonly<Record<string, Partial<Pick<NavEntry, "groupId">>>> = {
  financialDashboard: { groupId: "cash-day" }, cashRegister: { groupId: "cash-day" }, cashDrawerManagement: { groupId: "cash-day" }, cashInOut: { groupId: "cash-day" }, dayClosing: { groupId: "cash-day" },
  expenseManagement: { groupId: "payables-receivables" }, accountsPayable: { groupId: "payables-receivables" }, accountsReceivable: { groupId: "payables-receivables" }, paymentManagement: { groupId: "payables-receivables" }, paymentReconciliation: { groupId: "payables-receivables" }, refundManagement: { groupId: "payables-receivables" },
  taxGstManagement: { groupId: "tax-documents" }, invoiceManagement: { groupId: "tax-documents" }, creditNotes: { groupId: "tax-documents" },
  profitLoss: { groupId: "profitability" }, costManagement: { groupId: "profitability" },
};

const CUSTOMER_NAV_GROUPS: readonly NavGroup[] = [
  { id: "customer-base", labelKey: "navGroups.customerBase", itemIds: ["customerCrm", "customerGroups", "customerSegmentation"] },
  { id: "loyalty-rewards", labelKey: "navGroups.loyaltyRewards", itemIds: ["loyaltyPrograms", "membershipManagement", "rewardsCoupons", "giftCards"] },
  { id: "engagement", labelKey: "navGroups.engagement", itemIds: ["campaignManagement", "customerFeedback", "complaintsManagement"] },
];
const CUSTOMER_ENTRY_OVERRIDES: Readonly<Record<string, Partial<Pick<NavEntry, "groupId">>>> = {
  customerCrm: { groupId: "customer-base" }, customerGroups: { groupId: "customer-base" }, customerSegmentation: { groupId: "customer-base" },
  loyaltyPrograms: { groupId: "loyalty-rewards" }, membershipManagement: { groupId: "loyalty-rewards" }, rewardsCoupons: { groupId: "loyalty-rewards" }, giftCards: { groupId: "loyalty-rewards" },
  campaignManagement: { groupId: "engagement" }, customerFeedback: { groupId: "engagement" }, complaintsManagement: { groupId: "engagement" },
};

const WORKFORCE_NAV_GROUPS: readonly NavGroup[] = [
  { id: "team", labelKey: "navGroups.team", itemIds: ["staffManagement", "userDirectory", "attendance", "shiftScheduling", "leaveManagement"] },
  { id: "performance-pay", labelKey: "navGroups.performancePay", itemIds: ["payroll", "staffPerformance", "trainingCertification", "employeeActivity", "commissionManagement"] },
];
const WORKFORCE_ENTRY_OVERRIDES: Readonly<Record<string, Partial<Pick<NavEntry, "groupId">>>> = {
  staffManagement: { groupId: "team" }, userDirectory: { groupId: "team" }, attendance: { groupId: "team" }, shiftScheduling: { groupId: "team" }, leaveManagement: { groupId: "team" },
  payroll: { groupId: "performance-pay" }, staffPerformance: { groupId: "performance-pay" }, trainingCertification: { groupId: "performance-pay" }, employeeActivity: { groupId: "performance-pay" }, commissionManagement: { groupId: "performance-pay" },
};

const MULTI_BRANCH_NAV_GROUPS: readonly NavGroup[] = [
  { id: "branch-setup", labelKey: "navGroups.branchSetup", itemIds: ["branchOverview", "branchConfiguration", "branchUsers"] },
  { id: "branch-ops", labelKey: "navGroups.branchOps", itemIds: ["interBranchTransfers", "branchStockAllocation", "branchPricing", "branchTaxConfiguration"] },
  { id: "branch-insights", labelKey: "navGroups.branchInsights", itemIds: ["branchPerformance", "branchComparison", "consolidatedReports"] },
];
const MULTI_BRANCH_ENTRY_OVERRIDES: Readonly<Record<string, Partial<Pick<NavEntry, "groupId">>>> = {
  branchOverview: { groupId: "branch-setup" }, branchConfiguration: { groupId: "branch-setup" }, branchUsers: { groupId: "branch-setup" },
  interBranchTransfers: { groupId: "branch-ops" }, branchStockAllocation: { groupId: "branch-ops" }, branchPricing: { groupId: "branch-ops" }, branchTaxConfiguration: { groupId: "branch-ops" },
  branchPerformance: { groupId: "branch-insights" }, branchComparison: { groupId: "branch-insights" }, consolidatedReports: { groupId: "branch-insights" },
};

const REPORTS_BI_NAV_GROUPS: readonly NavGroup[] = [
  { id: "core-reports", labelKey: "navGroups.coreReports", itemIds: ["executiveReports", "salesReports", "productReports", "financialReports", "inventoryReports", "purchaseReports"] },
  { id: "people-ops-reports", labelKey: "navGroups.peopleOpsReports", itemIds: ["customerReports", "staffReports", "kitchenReports", "taxReports"] },
  { id: "analysis-custom", labelKey: "navGroups.analysisCustom", itemIds: ["profitabilityAnalysis", "customReportBuilder", "scheduledReports"] },
];
const REPORTS_BI_ENTRY_OVERRIDES: Readonly<Record<string, Partial<Pick<NavEntry, "groupId">>>> = {
  executiveReports: { groupId: "core-reports" }, salesReports: { groupId: "core-reports" }, productReports: { groupId: "core-reports" }, financialReports: { groupId: "core-reports" }, inventoryReports: { groupId: "core-reports" }, purchaseReports: { groupId: "core-reports" },
  customerReports: { groupId: "people-ops-reports" }, staffReports: { groupId: "people-ops-reports" }, kitchenReports: { groupId: "people-ops-reports" }, taxReports: { groupId: "people-ops-reports" },
  profitabilityAnalysis: { groupId: "analysis-custom" }, customReportBuilder: { groupId: "analysis-custom" }, scheduledReports: { groupId: "analysis-custom" },
};

const AUDIT_NAV_GROUPS: readonly NavGroup[] = [
  { id: "activity-audit", labelKey: "navGroups.activityAudit", itemIds: ["auditDashboard", "activityExplorer", "createHistory", "updateHistory", "deleteHistory", "restoreHistory"] },
  { id: "access-approvals", labelKey: "navGroups.accessApprovals", itemIds: ["loginSessionHistory", "accessControlHistory", "approvalHistory"] },
  { id: "business-audit", labelKey: "navGroups.businessAudit", itemIds: ["financialAudit", "inventoryAudit", "configurationAudit", "securityEvents", "dataExportHistory"] },
  { id: "compliance", labelKey: "navGroups.compliance", itemIds: ["recycleBin", "complianceReports"] },
];
const AUDIT_ENTRY_OVERRIDES: Readonly<Record<string, Partial<Pick<NavEntry, "groupId">>>> = {
  auditDashboard: { groupId: "activity-audit" }, activityExplorer: { groupId: "activity-audit" }, createHistory: { groupId: "activity-audit" }, updateHistory: { groupId: "activity-audit" }, deleteHistory: { groupId: "activity-audit" }, restoreHistory: { groupId: "activity-audit" },
  loginSessionHistory: { groupId: "access-approvals" }, accessControlHistory: { groupId: "access-approvals" }, approvalHistory: { groupId: "access-approvals" },
  financialAudit: { groupId: "business-audit" }, inventoryAudit: { groupId: "business-audit" }, configurationAudit: { groupId: "business-audit" }, securityEvents: { groupId: "business-audit" }, dataExportHistory: { groupId: "business-audit" },
  recycleBin: { groupId: "compliance" }, complianceReports: { groupId: "compliance" },
};

const AUTOMATION_NAV_GROUPS: readonly NavGroup[] = [
  { id: "workflow-setup", labelKey: "navGroups.workflowSetup", itemIds: ["workflowDashboard", "workflowBuilder", "approvalWorkflows", "automationRules", "eventTriggers"] },
  { id: "scheduling-alerts", labelKey: "navGroups.schedulingAlerts", itemIds: ["scheduledTasks", "notificationRules", "lowStockAutomation", "expiryAlerts", "orderEscalations", "dailyClosingAutomation"] },
  { id: "runs-recovery", labelKey: "navGroups.runsRecovery", itemIds: ["backgroundJobs", "executionHistory", "failedJobRecovery"] },
];
const AUTOMATION_ENTRY_OVERRIDES: Readonly<Record<string, Partial<Pick<NavEntry, "groupId">>>> = {
  workflowDashboard: { groupId: "workflow-setup" }, workflowBuilder: { groupId: "workflow-setup" }, approvalWorkflows: { groupId: "workflow-setup" }, automationRules: { groupId: "workflow-setup" }, eventTriggers: { groupId: "workflow-setup" },
  scheduledTasks: { groupId: "scheduling-alerts" }, notificationRules: { groupId: "scheduling-alerts" }, lowStockAutomation: { groupId: "scheduling-alerts" }, expiryAlerts: { groupId: "scheduling-alerts" }, orderEscalations: { groupId: "scheduling-alerts" }, dailyClosingAutomation: { groupId: "scheduling-alerts" },
  backgroundJobs: { groupId: "runs-recovery" }, executionHistory: { groupId: "runs-recovery" }, failedJobRecovery: { groupId: "runs-recovery" },
};

const INTEGRATIONS_NAV_GROUPS: readonly NavGroup[] = [
  { id: "channels", labelKey: "navGroups.channels", itemIds: ["paymentGateways", "onlineOrdering", "deliveryPlatforms", "accountingIntegrations", "taxIntegrations"] },
  { id: "messaging-api", labelKey: "navGroups.messagingApi", itemIds: ["emailSms", "whatsapp", "apiManagement", "webhooks", "externalSync"] },
  { id: "monitoring", labelKey: "navGroups.monitoring", itemIds: ["integrationDashboard", "integrationLogs"] },
];
const INTEGRATIONS_ENTRY_OVERRIDES: Readonly<Record<string, Partial<Pick<NavEntry, "groupId">>>> = {
  paymentGateways: { groupId: "channels" }, onlineOrdering: { groupId: "channels" }, deliveryPlatforms: { groupId: "channels" }, accountingIntegrations: { groupId: "channels" }, taxIntegrations: { groupId: "channels" },
  emailSms: { groupId: "messaging-api" }, whatsapp: { groupId: "messaging-api" }, apiManagement: { groupId: "messaging-api" }, webhooks: { groupId: "messaging-api" }, externalSync: { groupId: "messaging-api" },
  integrationDashboard: { groupId: "monitoring" }, integrationLogs: { groupId: "monitoring" },
};

const SYSTEM_NAV_GROUPS: readonly NavGroup[] = [
  { id: "org-access", labelKey: "navGroups.orgAccess", itemIds: ["organizationSettings", "businessSettings", "userManagement", "roleManagement", "permissionManagement", "approvalCenter", "subscriptionManagement"] },
  { id: "app-experience", labelKey: "navGroups.appExperience", itemIds: ["applicationSettings", "themeAppearance", "localization", "themeProfiles", "mobileAppManagement", "desktopAppManagement", "websiteManagement"] },
  { id: "infrastructure", labelKey: "navGroups.infrastructure", itemIds: ["backendApiManagement", "databaseManagement", "backupRecovery", "systemHealth", "errorMonitoring", "securityCenter", "dataRetention", "systemLogs", "deviceManagement"] },
];
const SYSTEM_ENTRY_OVERRIDES: Readonly<Record<string, Partial<Pick<NavEntry, "groupId">>>> = {
  organizationSettings: { groupId: "org-access" }, businessSettings: { groupId: "org-access" }, userManagement: { groupId: "org-access" }, roleManagement: { groupId: "org-access" }, permissionManagement: { groupId: "org-access" }, approvalCenter: { groupId: "org-access" }, subscriptionManagement: { groupId: "org-access" },
  applicationSettings: { groupId: "app-experience" }, themeAppearance: { groupId: "app-experience" }, localization: { groupId: "app-experience" }, themeProfiles: { groupId: "app-experience" }, mobileAppManagement: { groupId: "app-experience" }, desktopAppManagement: { groupId: "app-experience" }, websiteManagement: { groupId: "app-experience" },
  backendApiManagement: { groupId: "infrastructure" }, databaseManagement: { groupId: "infrastructure" }, backupRecovery: { groupId: "infrastructure" }, systemHealth: { groupId: "infrastructure" }, errorMonitoring: { groupId: "infrastructure" }, securityCenter: { groupId: "infrastructure" }, dataRetention: { groupId: "infrastructure" }, systemLogs: { groupId: "infrastructure" }, deviceManagement: { groupId: "infrastructure" },
};

const NAV_ENTRY_OVERRIDES: Readonly<Record<string, Partial<Pick<NavEntry, "prominent" | "groupId">>>> = {
  ...OVERVIEW_ENTRY_OVERRIDES,
  ...SERVICE_ENTRY_OVERRIDES,
  ...KITCHEN_ENTRY_OVERRIDES,
  ...INVENTORY_ENTRY_OVERRIDES,
  ...FINANCE_ENTRY_OVERRIDES,
  ...CUSTOMER_ENTRY_OVERRIDES,
  ...WORKFORCE_ENTRY_OVERRIDES,
  ...MULTI_BRANCH_ENTRY_OVERRIDES,
  ...REPORTS_BI_ENTRY_OVERRIDES,
  ...AUDIT_ENTRY_OVERRIDES,
  ...AUTOMATION_ENTRY_OVERRIDES,
  ...INTEGRATIONS_ENTRY_OVERRIDES,
  ...SYSTEM_ENTRY_OVERRIDES,
};

const SECTION_GROUPS: Partial<Record<string, readonly NavGroup[]>> = {
  overview: OVERVIEW_NAV_GROUPS,
  serviceOperations: SERVICE_NAV_GROUPS,
  kitchenOperations: KITCHEN_NAV_GROUPS,
  inventoryProcurement: INVENTORY_NAV_GROUPS,
  financeAccounting: FINANCE_NAV_GROUPS,
  customerMarketing: CUSTOMER_NAV_GROUPS,
  workforce: WORKFORCE_NAV_GROUPS,
  multiBranch: MULTI_BRANCH_NAV_GROUPS,
  reportsBi: REPORTS_BI_NAV_GROUPS,
  auditGovernance: AUDIT_NAV_GROUPS,
  automationWorkflows: AUTOMATION_NAV_GROUPS,
  integrationsConnectivity: INTEGRATIONS_NAV_GROUPS,
  systemAdministration: SYSTEM_NAV_GROUPS,
};

function navEntryFor(item: EnterpriseNavItem): NavEntry {
  const isAction = item.surface === "action";
  const hasRoute = Boolean(item.route);
  const quickAction =
    QUICK_ACTION_KEYS.has(item.key) && hasRoute && !item.route.includes("#");
  const override = NAV_ENTRY_OVERRIDES[item.key];
  return {
    id: item.key as NavKey,
    labelKey: `nav.${item.key}`,
    icon: NAV_ICONS[item.key] ?? FALLBACK_NAV_ICON,
    ...(isAction ? { action: "notifications" as NavAction } : { to: item.route }),
    ...(quickAction ? { quickAction: true } : {}),
    ...(override?.prominent ? { prominent: true } : {}),
    ...(override?.groupId ? { groupId: override.groupId } : {}),
    ...(item.permission ? { permission: item.permission } : {}),
    keywords: keywordsFor(item),
  };
}

/** 13 sections generated from the frozen enterprise catalog, deduplicated by destination. */
export const navigationSections: NavSection[] = ENTERPRISE_SECTIONS.map((section) => ({
  id: SECTION_IDS[section.id],
  labelKey: section.labelKey,
  icon: SECTION_ICONS[section.id],
  items: ENTERPRISE_NAV_ITEMS.filter(
    (item) => item.section === section.id && !DUPLICATE_NAV_KEYS.has(item.key),
  ).map(navEntryFor),
  ...(SECTION_GROUPS[section.id]?.length ? { groups: SECTION_GROUPS[section.id] } : {}),
}));

/** Primary actions pinned to the mobile bottom bar. Everything else stays in More. */
export const mobilePrimaryNavIds: NavKey[] = [
  "executiveDashboard",
  "posTerminal",
  "orderManagement",
  "kitchenDisplaySystem",
];

export function allNavEntries(): NavEntry[] {
  return navigationSections.flatMap((section) => section.items);
}

export function matchesNavSearch(
  entry: NavEntry,
  translatedLabel: string,
  translatedSection: string,
  query: string,
): boolean {
  const needle = query.trim().toLocaleLowerCase();
  if (!needle) return true;
  const haystack = [translatedLabel, translatedSection, ...(entry.keywords ?? [])]
    .join(" ")
    .toLocaleLowerCase();
  return haystack.includes(needle);
}

/** Minimal shape shared by catalog sections and AppLayout's labelled sections. */
type BreadcrumbSection = Omit<NavSection, "items"> & {
  label?: string;
  items: Array<NavEntry & { label?: string }>;
};

export interface BreadcrumbTrailItem {
  /** Translated through next-intl when present. */
  labelKey?: string;
  /** Literal label for catalog/hash segments that have no translation key. */
  label?: string;
  /** Internal href. Omitted for the current page. */
  href?: string;
}

function humanizeSegment(value: string): string {
  const spaced = value
    .replace(/[-_]+/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim();
  return spaced ? spaced.charAt(0).toUpperCase() + spaced.slice(1) : "";
}

/**
 * The single breadcrumb data source. Derived from the navigation catalog and
 * the real route hierarchy, so hash deep links, enterprise workspaces and
 * non-nav routes all get a meaningful trail instead of a "dashboard" fallback.
 */
export function buildBreadcrumbTrail(
  pathname: string,
  hash: string,
  sections: readonly BreadcrumbSection[] = navigationSections,
): BreadcrumbTrailItem[] {
  const trail: BreadcrumbTrailItem[] = [{ labelKey: "app.shell.home", href: "/" }];
  const candidates = sections.flatMap((section) =>
    section.items.map((item) => ({ item, section })),
  );

  // Prefer the most specific matching route (e.g. /admin/mobile over /admin).
  const mostSpecific = <T extends { item: NavEntry; section: BreadcrumbSection }>(
    matches: T[],
  ): T | undefined =>
    matches.sort(
      (left, right) =>
        navTarget(right.item.to ?? "").path.length -
        navTarget(left.item.to ?? "").path.length,
    )[0];

  // The base route crumb is resolved independently: for a deep link the exact
  // entry and its parent route are different navigation entries.
  const exact =
    hash && pathname
      ? mostSpecific(candidates.filter(({ item }) => isNavItemActive(item, pathname, hash)))
      : undefined;
  const base =
    mostSpecific(candidates.filter(({ item }) => isNavItemActive(item, pathname, ""))) ?? exact;

  if (base) {
    if (base.section.label || base.section.labelKey) {
      trail.push({ label: base.section.label, labelKey: base.section.labelKey });
    }
    // Deep links keep their base route as an intermediate, linked crumb.
    if (exact && exact.item.id !== base.item.id && exact.item.to) {
      trail.push({
        label: base.item.label,
        labelKey: base.item.labelKey,
        href: base.item.to,
      });
    }
    trail.push({
      label: exact?.item.label ?? base.item.label,
      labelKey: exact?.item.labelKey ?? base.item.labelKey,
    });
  } else {
    const enterpriseMatch = /^\/enterprise\/([^/]+)\/?$/.exec(pathname);
    if (enterpriseMatch) {
      const key = decodeURIComponent(enterpriseMatch[1]);
      const descriptor = ENTERPRISE_ITEM_BY_KEY.get(key);
      if (descriptor) {
        const section = ENTERPRISE_SECTIONS.find((entry) => entry.id === descriptor.section);
        if (section) trail.push({ label: section.label, labelKey: section.labelKey });
        trail.push({ label: descriptor.label, labelKey: descriptor.labelKey });
      } else {
        trail.push({ label: humanizeSegment(key) });
      }
    } else {
      const segments = pathname.split("/").filter(Boolean);
      trail.push({ label: humanizeSegment(segments[segments.length - 1] ?? "") });
    }
  }

  // A hash that is not a catalog deep link still describes the current view.
  if (hash && !exact) trail.push({ label: humanizeSegment(hash) });

  return trail;
}
