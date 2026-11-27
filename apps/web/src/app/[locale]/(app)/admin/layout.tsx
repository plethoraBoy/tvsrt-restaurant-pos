"use client";

import { LoaderCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useSyncExternalStore } from "react";
import { usePermissions } from "@/hooks/usePermissions";
import { Link, usePathname, useRouter } from "@/i18n/navigation";

const subscribeNoop = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

/** Client-side guard; server @Permissions guards remain authoritative. */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const t = useTranslations();
  const router = useRouter();
  const pathname = usePathname();
  const { isSuperAdmin, user } = usePermissions();
  const mounted = useSyncExternalStore(subscribeNoop, getClientSnapshot, getServerSnapshot);

  useEffect(() => {
    if (mounted && user && !isSuperAdmin) router.replace("/");
  }, [mounted, user, isSuperAdmin, router]);

  if (!mounted || !user || !isSuperAdmin) {
    return (
      <div
        role="status"
        aria-label={t("common.states.loading")}
        className="app-shell flex min-h-screen items-center justify-center bg-background"
      >
        <LoaderCircle size={20} className="animate-spin text-primary motion-reduce:animate-none" aria-hidden />
      </div>
    );
  }

  return (
    <>
      {/* Same catalog keys and real routes as the shell breadcrumb. */}
      <nav aria-label={t("app.shell.breadcrumb")} className="mb-4 flex items-center gap-2 text-xs text-muted">
        <Link href="/" className="hover:text-foreground">
          {t("app.shell.home")}
        </Link>
        <span aria-hidden>/</span>
        {pathname !== "/admin" ? (
          <>
            <Link href="/admin" className="hover:text-foreground">
              {t("nav.roleManagement")}
            </Link>
            <span aria-hidden>/</span>
          </>
        ) : null}
        <span className="font-semibold text-foreground" aria-current="page">
          {pathname === "/admin/mobile"
            ? t("nav.mobileAppManagement")
            : pathname === "/admin/backend"
              ? t("nav.backendApiManagement")
              : t("nav.roleManagement")}
        </span>
      </nav>
      {children}
    </>
  );
}
