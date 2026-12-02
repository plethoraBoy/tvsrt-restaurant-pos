"use client";

import type { ReactNode } from "react";
import type { EnterpriseNavItem } from "@restaurant-pos/shared";
import { Badge } from "@restaurant-pos/ui";
import { useTranslations } from "next-intl";
import { BusinessPageHeader } from "@/components/business/BusinessPageHeader";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/PageStates";
import { humanizeColumn } from "@/lib/enterprise/contract";
import { translatedLabel, type EnterpriseTranslator } from "@/lib/enterprise/i18n";

interface EnterprisePageShellProps {
  descriptor: EnterpriseNavItem;
  canView?: boolean;
  loading?: boolean;
  error?: boolean;
  empty?: boolean;
  actions?: ReactNode;
  children?: ReactNode;
}

/**
 * Shared heading, breadcrumb, permission badge and page states for all three
 * enterprise workspace surfaces. Visual styling comes from global tokens via
 * the existing shared primitives.
 */
export function EnterprisePageShell({
  descriptor,
  canView = true,
  loading = false,
  error = false,
  empty = false,
  actions,
  children,
}: EnterprisePageShellProps) {
  const nav = useTranslations("nav") as EnterpriseTranslator;
  const descriptions = useTranslations("enterprise.descriptions") as EnterpriseTranslator;
  const common = useTranslations("enterprise.common") as EnterpriseTranslator;
  const label = translatedLabel(nav, descriptor.key, descriptor.label);
  const description = translatedLabel(
    descriptions,
    descriptor.key,
    `${label} · ${humanizeColumn(descriptor.surface)}`,
  );

  return (
    <div
      className="mx-auto w-full max-w-[var(--layout-content-max-width)] space-y-4 sm:space-y-5"
      data-testid="enterprise-workspace"
      data-enterprise-key={descriptor.key}
      data-enterprise-surface={descriptor.surface}
    >
      {/* Breadcrumb is owned solely by the app shell; the catalog-derived trail
          already includes the section label for enterprise workspaces. */}

      <BusinessPageHeader
        title={label}
        subtitle={description}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              tone={canView ? "info" : "danger"}
              data-testid="enterprise-permission-badge"
              title={descriptor.permission || "superadmin"}
            >
              {descriptor.permission || "superadmin"}
            </Badge>
            {actions}
          </div>
        }
      />

      {canView ? (
        <>
          {loading ? (
            <div data-testid="enterprise-loading">
              <LoadingState label={common("loading")} />
            </div>
          ) : null}
          {error ? (
            <div data-testid="enterprise-error">
              <ErrorState label={translatedLabel(common, "error", "Something went wrong")} />
            </div>
          ) : null}
          {empty ? (
            <div data-testid="enterprise-empty">
              <EmptyState label={common("empty")} />
            </div>
          ) : null}
          {children}
        </>
      ) : (
        <div data-testid="enterprise-permission-denied">
          <ErrorState label={common("noPermission")} />
        </div>
      )}
    </div>
  );
}
