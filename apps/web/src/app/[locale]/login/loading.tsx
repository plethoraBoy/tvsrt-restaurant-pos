import { getTranslations } from "next-intl/server";
import BrandMark from "@/components/shared/BrandMark";

export default async function LoginLoading() {
  const t = await getTranslations("common");

  return (
    <div className="app-shell flex min-h-dvh bg-background">
      <div
        role="status"
        aria-live="polite"
        aria-label={t("states.loading")}
        className="mx-auto flex w-full max-w-[var(--layout-auth-form-max-width)] flex-col items-center justify-center gap-4 px-6 text-center"
      >
        <BrandMark
          width={68}
          surface="auto"
          alt=""
          loading="eager"
          className="animate-pulse motion-reduce:animate-none"
        />
        <p className="text-sm font-medium text-muted">{t("states.loading")}</p>
      </div>
    </div>
  );
}
