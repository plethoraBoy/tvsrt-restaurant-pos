import { getTranslations } from "next-intl/server";
import BrandMark from "@/components/shared/BrandMark";

export default async function LoginLoading() {
  const t = await getTranslations("common");

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-6">
      <div
        role="status"
        aria-live="polite"
        aria-label={t("states.loading")}
        className="flex flex-col items-center gap-3 text-center"
      >
        <BrandMark
          size={56}
          surface="auto"
          alt=""
          loading="eager"
        />
        <p className="text-sm font-medium text-muted">{t("states.loading")}</p>
      </div>
    </div>
  );
}
