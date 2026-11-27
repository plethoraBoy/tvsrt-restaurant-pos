"use client";

import { useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Check, ChevronDown, MapPin } from "lucide-react";
import {
  Dropdown,
  DropdownContent,
  DropdownItem,
  DropdownTrigger,
} from "@restaurant-pos/ui";
import api from "@/lib/api";
import { cn } from "@/lib/cn";
import { connectSocket } from "@/lib/socket";
import { useAuthStore } from "@/store/authStore";
import { useCartStore } from "@/store/cartStore";
import { usePermissions } from "@/hooks/usePermissions";
import type { BranchRecord } from "@/components/business/types";
import ConnectivityBadge from "@/components/layout/ConnectivityBadge";

/**
 * Active branch + real connectivity state. Switching is only offered to users
 * who can view branches; their server session still decides which data they may
 * read, so this never widens backend scope.
 */
export default function BranchSelector({
  collapsed = false,
  compact = false,
  className,
}: {
  collapsed?: boolean;
  compact?: boolean;
  className?: string;
}) {
  const t = useTranslations("app.shell");
  const labels = useTranslations("common.labels");
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const updateUser = useAuthStore((state) => state.updateUser);
  const { can, isSuperAdmin } = usePermissions();
  const canSwitch = isSuperAdmin || can("branches.view") || can("branches.manage");

  const branchesQuery = useQuery({
    queryKey: ["branches"],
    queryFn: async () => (await api.get<BranchRecord[]>("/branches")).data,
    enabled: canSwitch,
    staleTime: 60_000,
  });

  const branches = useMemo(() => branchesQuery.data ?? [], [branchesQuery.data]);
  const activeBranch = branches.find((branch) => branch.id === user?.branchId);
  const branchLabel = activeBranch?.name ?? user?.branchName ?? labels("allBranches");

  const clearBranch = () => {
    if (!user) return;
    updateUser({ ...user, branchId: undefined, branchName: undefined });
    useCartStore.getState().reset();
    void queryClient.invalidateQueries();
  };

  const selectBranch = (branch: BranchRecord) => {
    updateUser({
      ...(user ?? {
        id: "",
        name: "",
        email: "",
        role: "",
      }),
      branchId: branch.id,
      branchName: branch.name,
    });
    connectSocket(branch.id);
    useCartStore.getState().reset();
    void queryClient.invalidateQueries();
  };

  const content = (
    <>
      <MapPin
        size={compact ? 12 : 14}
        className={cn("shrink-0", compact ? "text-muted" : "text-sidebar-muted")}
        aria-hidden
      />
      {!collapsed ? (
        <span className="min-w-0 truncate font-medium">{branchLabel}</span>
      ) : null}
      {!compact ? <ConnectivityBadge showLabel={!collapsed} /> : null}
      {canSwitch && !collapsed ? (
        <ChevronDown
          size={13}
          className={cn("shrink-0", compact ? "text-muted" : "text-sidebar-muted")}
          aria-hidden
        />
      ) : null}
    </>
  );

  const shellClass = cn(
    compact
      ? "flex min-w-0 items-center gap-2 rounded-[var(--radius-md)] border border-transparent bg-transparent px-1.5 py-1 text-caption font-medium text-foreground outline-none transition-colors hover:bg-surface focus-visible:ring-2 focus-visible:ring-primary-readable"
      : "sidebar-workspace min-w-0",
    collapsed && !compact && "sidebar-workspace--compact",
    className,
  );

  if (!canSwitch) {
    return (
      <div className={shellClass} title={`${labels("branch")}: ${branchLabel}`}>
        {content}
      </div>
    );
  }

  return (
    <Dropdown placement="bottom-start">
      <DropdownTrigger
        className={shellClass}
        aria-label={`${t("selectBranch")}: ${branchLabel}`}
        title={`${labels("branch")}: ${branchLabel}`}
      >
        {content}
      </DropdownTrigger>
      <DropdownContent label={t("selectBranch")} className="w-64">
        <p className="px-2 pb-1 text-micro font-semibold uppercase tracking-wider text-muted">
          {t("selectBranch")}
        </p>
        <DropdownItem
          icon={
            !user?.branchId ? <Check size={14} aria-hidden /> : <MapPin size={14} aria-hidden />
          }
          onSelect={clearBranch}
        >
          {labels("allBranches")}
        </DropdownItem>
        {branches.length === 0 ? (
          <p className="px-2 py-3 text-xs text-muted">
            {branchesQuery.isLoading ? t("loadingBranches") : t("noBranches")}
          </p>
        ) : (
          branches.map((branch) => (
            <DropdownItem
              key={branch.id}
              icon={
                branch.id === user?.branchId ? (
                  <Check size={14} aria-hidden />
                ) : (
                  <MapPin size={14} aria-hidden />
                )
              }
              onSelect={() => selectBranch(branch)}
            >
              <span className="flex min-w-0 flex-col">
                <span className="truncate">{branch.name}</span>
                {branch.code ? (
                  <span className="truncate text-micro text-muted">{branch.code}</span>
                ) : null}
              </span>
            </DropdownItem>
          ))
        )}
      </DropdownContent>
    </Dropdown>
  );
}
