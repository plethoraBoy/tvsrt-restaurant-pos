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
  permission?: string;
  /** Additional search terms; use plain words, never translated UI copy. */
  keywords?: string[];
}

export interface NavSection {
  id: NavSectionId;
  labelKey: string;
  icon: LucideIcon;
  items: NavEntry[];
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
  liveOperations: Activity,
  businessPerformance: ChartNoAxesCombined,
  alertsNotifications: Bell,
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
  liveOperations: ["realtime", "current"],
  businessPerformance: ["kpi", "insights"],
  alertsNotifications: ["alerts", "messages", "அறிவிப்புகள்"],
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

function navEntryFor(item: EnterpriseNavItem): NavEntry {
  const isAction = item.surface === "action";
  const hasRoute = Boolean(item.route);
  const quickAction =
    QUICK_ACTION_KEYS.has(item.key) && hasRoute && !item.route.includes("#");
  return {
    id: item.key as NavKey,
    labelKey: `nav.${item.key}`,
    icon: NAV_ICONS[item.key] ?? FALLBACK_NAV_ICON,
    ...(isAction ? { action: "notifications" as NavAction } : { to: item.route }),
    ...(quickAction ? { quickAction: true } : {}),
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
