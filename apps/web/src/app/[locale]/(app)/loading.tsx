import { getTranslations } from "next-intl/server";
import BrandMark from "@/components/shared/BrandMark";

export default async function AppLoading() {
  const t = await getTranslations("common");

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={t("states.loading")}
      className="flex min-h-[60vh] w-full flex-col items-center justify-center gap-4 px-6 text-center"
    >
      <BrandMark
        width={60}
        surface="auto"
        alt=""
        loading="eager"
        className="animate-pulse motion-reduce:animate-none"
      />
      <p className="text-sm font-medium text-muted">{t("states.loading")}</p>
    </div>
  );
}
