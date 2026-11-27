"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Checkbox } from "@restaurant-pos/ui";
import type { ImageMetadata } from "@/lib/menu/types";

export function ImageMetadataFields({
  value,
  onChange,
}: {
  value: ImageMetadata;
  onChange: (next: ImageMetadata) => void;
}) {
  const t = useTranslations();
  // null = follow the saved value; an explicit toggle overrides it without
  // needing an effect that would cause a cascading render.
  const [enabledOverride, setEnabledOverride] = useState<boolean | null>(null);
  const enabled = enabledOverride ?? Boolean(value.imageUrl);
  const update = (key: keyof ImageMetadata, next: string) => onChange({ ...value, [key]: next });

  const setEnabledImage = (next: boolean) => {
    setEnabledOverride(next);
    if (!next) onChange({ imageUrl: "", imageAlt: "", imageCredit: "" });
  };

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <Checkbox
          label={t("menu.fields.enableImage")}
          checked={enabled}
          onCheckedChange={setEnabledImage}
        />
      </div>
      {enabled ? (
        <>
          <label className="block">
            <span className="field-label">{t("menu.fields.imageUrl")}</span>
            <input
              className="control-input w-full min-w-0"
              placeholder={t("menu.fields.imageUrl")}
              value={value.imageUrl}
              onChange={(event) => update("imageUrl", event.target.value)}
            />
          </label>
          <label className="block">
            <span className="field-label">{t("menu.fields.imageAlt")}</span>
            <input
              className="control-input w-full min-w-0"
              placeholder={t("menu.fields.imageAlt")}
              value={value.imageAlt}
              onChange={(event) => update("imageAlt", event.target.value)}
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="field-label">{t("menu.fields.imageCredit")}</span>
            <input
              className="control-input w-full min-w-0"
              placeholder={t("menu.fields.imageCredit")}
              value={value.imageCredit}
              onChange={(event) => update("imageCredit", event.target.value)}
            />
          </label>
          {value.imageUrl ? (
            <div className="overflow-hidden rounded-[var(--radius-md)] border border-line bg-surface sm:col-span-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={value.imageUrl} alt={value.imageAlt} className="h-24 w-full object-cover" />
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
