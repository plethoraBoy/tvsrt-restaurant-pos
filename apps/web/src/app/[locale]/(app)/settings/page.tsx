"use client";

import { useTranslations } from "next-intl";
import SyncStatus from "@/components/common/SyncStatus";
import LocaleSwitcher from "@/components/layout/LocaleSwitcher";
import ThemeSwitcher from "@/components/layout/ThemeSwitcher";
import { DeckHead, DeckPanel } from "@/components/deck";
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

  const sections = [
    { id: "appearance", label: t("settings.sections.appearance") },
    { id: "profile", label: t("settings.users.title") },
    { id: "sync", label: "Sync" },
  ];

  return (
    <div className="deck-wrap">
      <DeckHead
        eyebrow="Operating configuration"
        title={t("settings.title")}
        description={t("settings.sections.general")}
      />

      <div className="deck-grid">
        <DeckPanel className="deck-span-3" eyebrow="Index" title={t("settings.title")}>
          <nav className="flex flex-col" aria-label={t("settings.title")}>
            {sections.map((section) => (
              <a
                key={section.id}
                href={`#${section.id}`}
                className="border-b border-line py-2 text-xs font-medium text-muted last:border-0 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--deck-accent)]"
              >
                {section.label}
              </a>
            ))}
          </nav>
        </DeckPanel>

        <div className="deck-span-9 space-y-3">
          <section id="appearance" className="scroll-mt-4">
            <DeckPanel eyebrow="Display and language" title={t("settings.sections.appearance")}>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block min-w-0 space-y-1.5">
                  <span className="field-label">{t("settings.fields.theme")}</span>
                  <ThemeSwitcher className="control-input w-full min-w-0" />
                </label>
                <label className="block min-w-0 space-y-1.5">
                  <span className="field-label">{t("common.labels.language")}</span>
                  <LocaleSwitcher className="control-input w-full min-w-0" />
                </label>
              </div>
            </DeckPanel>
          </section>

          <section id="profile" className="scroll-mt-4">
            <DeckPanel eyebrow="Account" title={t("settings.users.title")} flush>
              {profileRows.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="deck-ledger">
                    <thead>
                      <tr>
                        <th>{t("settings.sections.profile")}</th>
                        <th>{t("common.labels.name")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {profileRows.map((row) => (
                        <tr key={row.label}>
                          <td className="deck-metric__label whitespace-nowrap">{row.label}</td>
                          <td className="break-words font-medium">{row.value}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="p-3 text-sm text-muted">{t("common.states.empty")}</p>
              )}
            </DeckPanel>
          </section>

          <section id="sync" className="scroll-mt-4">
            <DeckPanel eyebrow="Connectivity" title="Sync">
              <SyncStatus />
            </DeckPanel>
          </section>
        </div>
      </div>
    </div>
  );
}
