"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@restaurant-pos/ui";
import BrandMark from "@/components/shared/BrandMark";
import { captureWebException } from "@/lib/monitoring";

export default function Error({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const t = useTranslations();
  const common = useTranslations("common");

  useEffect(() => {
    console.error(error);
    captureWebException(error, { operation: "route.error" });
  }, [error]);

  return (
    <main className="app-shell flex min-h-dvh items-center justify-center bg-background px-5 py-10">
      <section className="w-full max-w-md rounded-[var(--radius-lg)] border border-line bg-card p-6 text-center shadow-card sm:p-8">
        <BrandMark width={64} surface="auto" alt="" loading="eager" className="mx-auto" />
        <p className="mt-5 text-caption font-semibold uppercase tracking-[var(--tracking-label)] text-primary">
          {t("app.name")}
        </p>
        <h1 className="mt-2 text-xl font-semibold tracking-tight text-foreground">
          {common("states.error")}
        </h1>
        <Button
          type="button"
          onClick={retry}
          className="mt-6 h-11 w-full rounded-[var(--radius-md)] text-sm font-semibold"
        >
          {common("actions.retry")}
        </Button>
      </section>
    </main>
  );
}
