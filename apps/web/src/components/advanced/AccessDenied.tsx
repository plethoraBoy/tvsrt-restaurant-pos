"use client";

import { Alert } from "@restaurant-pos/ui";
import { useTranslations } from "next-intl";

export default function AccessDenied() {
  const t = useTranslations("common");

  return (
    <Alert
      tone="danger"
      title={t("states.error")}
      description={t("noPermission")}
    />
  );
}
