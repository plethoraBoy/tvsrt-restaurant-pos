"use client";

import { useTranslations } from "next-intl";
import SyncStatus from "@/components/common/SyncStatus";
import LocaleSwitcher from "@/components/layout/LocaleSwitcher";
import ThemeSwitcher from "@/components/layout/ThemeSwitcher";
import { useAuthStore } from "@/store/authStore";

export default function SettingsPage() {
  const t = useTranslations();
  const user = useAuthStore((state) => state.user);

  const profileRows = [
    { label: t("settings.users.name"), value: user?.name },
    { label: t("settings.users.email"), value: user?.email },
    { label: t("settings.users.role"), value: user?.role },
    { label: t("settings.users.branch"), value: user?.branchName },
    { label: t("settings.users.userId"), value: user?.id },
  ].filter((row) => row.value);

  return (
    <div className="mx-auto w-full max-w-4xl space-y-5">
      <div className="page-header">
        <div>
          <h1 className="page-title">{t("settings.title")}</h1>
          <p className="mt-1 text-sm text-muted">{t("settings.sections.general")}</p>
        </div>
      </div>

      <section className="panel">
        <div className="panel-header">
          <h2 className="section-title">{t("settings.sections.appearance")}</h2>
        </div>
        <div className="panel-body">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block min-w-0 space-y-1.5">
              <span className="field-label">{t("settings.fields.theme")}</span>
              <ThemeSwitcher className="control-input w-full min-w-0" />
            </label>
            <label className="block min-w-0 space-y-1.5">
              <span className="field-label">{t("common.labels.language")}</span>
              <LocaleSwitcher className="control-input w-full min-w-0" />
            </label>
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-header">
          <h2 className="section-title">{t("settings.users.title")}</h2>
        </div>
        <div className="panel-body">
          {profileRows.length > 0 ? (
            <dl className="grid gap-3 sm:grid-cols-2">
              {profileRows.map((row) => (
                <div
                  key={row.label}
                  className="min-w-0 rounded-[var(--radius-md)] border border-line bg-surface/40 px-4 py-3"
                >
                  <dt className="text-xs font-medium uppercase tracking-wide text-muted">{row.label}</dt>
                  <dd className="mt-1 break-words text-sm font-medium text-foreground">{row.value}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="text-sm text-muted">{t("common.states.empty")}</p>
          )}
        </div>
      </section>

      <SyncStatus />
    </div>
  );
}
